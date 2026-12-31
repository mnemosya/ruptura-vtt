"use client";

/** O combate por cima do mapa: rodada, placas, cartão, barra e o menu do botão direito. */

import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import type { PontoAxial } from "../dominio/escalaMapa";
import type { PedidoDaFicha } from "../dominio/targets";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import type { HudMutationInput, SelectedTokenHudData } from "@/lib/vtt/hudTypes";
import { elementoEhEditavel } from "../ferramentas/controlador";
import { AnimacoesDeCombate } from "./animacao/AnimacoesDeCombate";
import { METROS_DO_EMPURRAO } from "./criticos";
import { ItensNoChao } from "./ItensNoChao";
import type { PintorDoCombate } from "./animacao/pintorDoCombate";
import { type NoMapa, raioDoDesenho } from "./animacao/roteiro";
import type { EstadoTrilha, Participante } from "./modelo";
import type { CaminhoPlanejado } from "./caminho";
import { BarraDoTurno } from "./BarraDoTurno";
import { CartaoDeRecursos, useRecursosDoToken } from "./CartaoDeRecursos";
import type { Reparar } from "./Armadura";
import { metrosEntre, adiante, deMetros } from "./area";
import { type Arsenal, type Catalogos, type Opcao, atalhosDaBarra, comMira, doArsenalNoMapa, daMateria, esferasSuspensas, fimDoEficaz, montarArsenal, noAlcance, porNoAtalho } from "./arsenal";
import { ANCORAR, ARPAO, ARPAO_NO_PONTO, CAMPO_CONGELADO, CARGA_REMOTA, CHAMADA, CONDUCAO, ESCONDIDA, FIO, IMPULSO, PUXAR, SORVER, VERTENTE_DO_ARSENAL, type Rastro, doTiroDe, ehInstalado } from "./arsenalNoMapa";
import { RastroDaMarca } from "./RastroDaMarca";
import { RastroDoImpulso } from "./RastroDoImpulso";
import { BRASA, METROS_DO_IMPULSO, VORAGEM, acesaDe, atravessam, ehRevenant, impulsoDe, projeteisDe, semRecuperar, vinculadas, vitalidadeDe } from "./familias";
import type { Leitura } from "./JanelaDaDescricao";
import { AbasDasFaixas } from "./AbasDasFaixas";
import { type Lutador, type ReacaoNaAcao, esquivouComFolga, oQueFaltaNaTroca, quemDecide, teveDano, usaSistema } from "./troca";
import { useAssombrar } from "./Assombrar";
import { ReacoesNaAcao } from "./ReacoesNaAcao";
import { useSubstituir } from "./SubstituirNaMesa";
import type { Aba, AbaEncerrada, Guardada } from "./guardadas";
import { alcanceDoEmpurrao, chaveDaFaixa, faseDe, funcionou, lerConjuracoes, oQueFalta, pedeOVeredito } from "./conjuracao";
import { type Dispositivo, type Efeito, aVista, contorno, dentroDoLugar, emQuem, laplaceDe, valeEm } from "./efeitos";
import { FaixaDaConjuracao, FaixaDeMira, LinhaDeReacoes, type ReacaoMagica } from "./FaixaDaMagia";
import { ABSORVER, ARRANQUE, BLACKOUT, CONTRAVETOR, DEFLETIR, ESCUDO_INSTINTIVO, EMBALO, ESFERAS, HESITACAO, LAPLACE, METROS_DE_LAPLACE, PACOTE, PRUMO, PULSO, SOBRESSALTO, BARREIRA, TROCA, USURPACAO, magiaDoCombate, pagaReacao, noNivel, serveAoAliado } from "./magias";
import { contraOImpulso, devePuxar, manadaEm } from "./mente";
import { CartaoDoDispositivo, CartaoDoEfeito, MagiasNoMapa, type Marcado, pertoDe } from "./MagiasNoMapa";
import { d4DosSurtos, surtosDoPreparo } from "./SurtosDaMagia";
import { impactoNaMagia, pontosDos } from "./surtos";
import { type Preparo, PASSO_DO_GIRO, areaDaMagia, coneDaMagia, destinoDoEmpurrao, gira, limiteDaMira, mirar, ondeMirar, pararNaParede, preparoInicial, quedasDoArremesso, semMira } from "./mira";
import { ARSENAL, CAMA, GIRO, RICOCHETE, cargaDe, chavesDoTeste } from "./noAtaque";
import { cruzaGiro, pelaSuperficie, superficies } from "./quique";
import { type PedidoDaMagia, useConjuracao } from "./useConjuracao";
import { envenenarAction } from "../acoes/conjuracaoActions";
import { grausDaDirecao, pelasCostas } from "../dominio/direcao";
import type { EstadoPorta } from "../dominio/paredes";
import { type PortaNoMapa, type Segmento, paraAxial, paraMundo, seVe } from "../dominio/visao";
import { type AcoesDoCartao, type EscolhaDaFicha, type ParteDoCartao, CartaoDoAliado, CartaoDoAlvo, CartaoDoChao, CartaoDoPersonagem, TelaCarregando, TelaDeItens, TelaDeMagias, TesteNoPonto } from "./CartaoDeAcao";
import { CartaoDaMagia, resumoDaMira } from "./CartaoDaMagia";
import { FaixaDaProva } from "./FaixaDaProva";
import { ArcosDoDesvio, FaixaDoDesvio, quemDesvia, useDesvio } from "./DesvioNoMapa";
import { METROS_DO_DESVIO, reparteOsDesvios } from "./familias";
import { vagasDecididas } from "./serpentina";
import { FaixaDaTroca, sinal } from "./FaixaDaTroca";
import { type AcaoDaProva, type PontoDaProva, conseguiu, ehOfensiva, faseDaProva, margemContra, metrosDaFalha, pontoEm, provaEspera } from "./prova";
import { useProva } from "./useProva";
import { guardarAtalhosAction } from "../acoes/atalhosActions";
import { enviarItemAoChatAction } from "../acoes/itemChatActions";
import { enviarMagiaAoChatAction } from "../acoes/magiaChatActions";
import { desfazerRecargaAction, recarregarAction, sacarAction } from "../acoes/bolsaActions";
import { CaminhoNoPalco, EtiquetaDeMover, LARANJA, MiraDoMovimento } from "./Deslocamento";
import { readSelectedTokenHudAction } from "../acoes/hudActions";
import { condicaoAction, condicaoSemCombateAction, estabilizarAction, ferimentoAction, mudarColapsoAction, resolverFimAction, testarColapsoAction } from "../acoes/corpoActions";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import { CartaoDoCaido, type EscolhaDoColapso, FimDaRodada } from "./Colapso";
import { d4DoProximoPonto } from "@/lib/character/sobrecargaCobranca";
import { ehMagista } from "./arsenal";
import { type ComEscolha, aEscolher, dadosDoTeste, maoDoTeste, paresDe, pedirEscolha } from "./dadoDeSobrecarga";
import { limiteSobrecarga } from "@/lib/character";
import { type ObjetoDaCena, coladoEm, objetoEntre } from "./cobertura";
import { CD_DO_VENENO, ESTADO_LIMPO, type Queda, ajustesDoTeste, dadoDoFim, espelhar, espelhoDaFicha, estaForaDeAcao, nomeSemSentidos, pendenteNoFim, quedasDe, testarQueda, ultimoTeste } from "./estado";
import { ehFora } from "./fora";
import type { ReciboDeRecarga } from "./recarga";
import { DicaDoLugar } from "../token/CriarToken";
import { IconeDaCondicao } from "./icones";
import { type Etiqueta, IconeDaEtiqueta, etiquetasDe } from "./etiquetas";
import type { RespostaDoServidor } from "./useCombate";
import { type ComandoCombate, type FormaDeMover, andarDe, custoDeMover, opcoesDeMover, acaoSemCusto, paDaProximaAcao, reacoesRestantes } from "./modelo";
import { useReservar } from "./reserva";
import { Retrato, corDoLado, corDosTracos, estiloVar } from "./pecas";
import type { EscolhaDoDado } from "./useEscolhaDoDado";
import { type CanalDaTroca, type MaisDaReacao, type PedidoDaTela, testeDaReacao, useTroca } from "./useTroca";
import { ColunasDeTurno, LinhaDaRodada } from "./TurnosNoPalco";
import { ouvirCatalogos } from "@/features/vtt/leituras/catalogosDaMesa";

/** Onde o menu foi aberto: num token ou num ponto do chão. */
export interface AlvoDoMenu { tokenId: string | null; ponto: PontoAxial; tela: { x: number; y: number }; /** Onde a mão clicou. */ toque: { x: number; y: number } }

interface Movimento { forma: FormaDeMover; caminho: CaminhoPlanejado | null; /** Arranque ou Propulsão, e em quem o Arranque termina. */ magia?: Opcao; contra?: string | null }
/** Uma magia sendo preparada: primeiro na faixa, mirando; depois no cartão. */
interface Feitico { o: Opcao; x: Preparo; centro: PontoAxial | null; rumo: PontoAxial | null; /** Quanto a parede ou o cone já girou, em graus. */ giro: number; /** A mira está completa: o cartão abre. */ pronto: boolean; /** Transposição: a origem já foi escolhida. */ cliques: number; /** Quando começou a preparar. */ em: number; disp: Dispositivo | null; porta: { id: string; abrir: boolean } | null; /** Troca e Enlace: quem já foi escolhido. */ gente: string[] }
const novoFeitico = (o: Opcao, x: Preparo, mais: Partial<Feitico> = {}): Feitico => ({ o, x, centro: null, rumo: null, giro: 0, pronto: semMira(o.magia!, x), cliques: 0, em: Date.now(), disp: null, porta: null, gente: [], ...mais });
/** A parede ou o obstáculo ao lado de quem está em `c`: até 1 m do corpo. */
function paredePerto(c: PontoAxial, segmentos: readonly Segmento[], objetos: readonly ObjetoDaCena[]): PontoAxial | null {
  const o = paraMundo(c), pontos = segmentos.map((s) => {
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, t = Math.max(0, Math.min(1, ((o.x - s.a.x) * dx + (o.y - s.a.y) * dy) / (dx * dx + dy * dy || 1)));
    return paraAxial({ x: s.a.x + dx * t, y: s.a.y + dy * t });
  });
  return [...pontos, ...objetos.flatMap((x) => (x.pd === 0 ? [] : x.pontos))].map((q) => ({ q, d: metrosEntre(c, q) })).filter((x) => x.d <= 1.5).sort((a, b) => a.d - b.d)[0]?.q ?? null;
}
/** O lado do hexágono, nas unidades em que o mapa desenha. */
const TAM_NO_MAPA = 26;
/** O dado que o Segundo Desfecho refaz. */
const COR_DO_REFEITO = "#5cc8ff", COR_DA_REACAO = "#9fb4c7";
/** Do ponteiro à porta que a Mão Invisível abre, em metros. */
const PERTO_DA_PORTA = 1.5;

/** Os metros que contam: Manobrar e Saltar passam por cima do terreno difícil. */
export const metrosDaForma = (c: { custo: number; metros: number }, f?: FormaDeMover) => (f === "manobrar" || f === "saltar" || f === "magia" ? c.metros : c.custo);

export function MesaDeCombate(p: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; podeComandar: (tokenId: string) => boolean;
  /** Atacar pedido por fora (Shift+Q): `n` muda a cada pedido; `arma`, quando já veio escolhida. */ pedidoDeAtaque: { n: number; arma: string }; /** O que se pediu pelo anel ou pelo teclado, além de Atacar. */ pedidoDeTela: { n: number; faz: "conjurar" | "item" | "acoes" | "ponto" | "ficha"; /** Investigar ou Arrombar num Ponto de Interesse, e onde ele está na tela. */ ponto?: PontoDaProva & { ancora: { x: number; y: number } }; /** O que se escolheu na ficha. */ pedido?: PedidoDaFicha };
  /** Usa o item já escolhido, em si ou em quem está perto. */ onUsarItem: (tokenId: string, o: Opcao, alvoId: string) => void; /** Alvo marcado por quem age. */ marcado: string | null; narrador: boolean; tokenPorId: ReadonlyMap<string, TokenApresentacao>;
  /** Quem a barra e o menu comandam. */ emAcao: Participante | null; /** Em combate, o token clicado que não é quem age: o canto mostra ele. */ noCanto?: { token: TokenApresentacao; dados: SelectedTokenHudData; mudar: (m: HudMutationInput) => void } | null;
  alvo: AlvoDoMenu | null; onAlvo: (a: AlvoDoMenu | null, direito?: boolean) => void;
  ferramentas: boolean; onFerramentas: () => void; onMenu: (botao: HTMLElement) => void;
  comandar: (c: ComandoCombate) => void; pelaFicha: (enviar: (onde: { campaignId: string; sceneId: string }) => Promise<RespostaDoServidor>) => Promise<void>; voltarPara: (e: EstadoTrilha) => void;
  /** Abre a arma, magia ou item já escolhido; com alvo, marca o alvo antes. */ onUsar: (tokenId: string, o: Opcao, alvoId?: string) => void;
  buscarCatalogos: (campaignId: string) => Promise<Catalogos | null>; onFocar: (id: string) => void; onAbrirFicha: (characterId: string) => void; onAquecerFicha: () => void; onMenuDoToken: (id: string, x: number, y: number) => void; onErro: (e: string) => void;
  canal: CanalDaTroca; /** Os dois dados de quem é magista, e a troca. */ escolhaDoDado: EscolhaDoDado;
  naTela: (p: PontoAxial) => { x: number; y: number } | null; paraPonto: (x: number, y: number) => PontoAxial | null;
  lugarDe: (id: string) => { centro: PontoAxial; raio: number } | null; metrosAte: (id: string, p: PontoAxial) => number;
  /** Quem ataca vira para o alvo. */ virarPara: (id: string, alvo: PontoAxial) => void;
  planejar: (id: string, destino: PontoAxial) => CaminhoPlanejado | null;
  mover: (id: string, c: CaminhoPlanejado, forma: FormaDeMover) => void;
  /** Movimento forçado: não gasta PA nem conta como andar. */ empurrar: (id: string, c: CaminhoPlanejado) => void;
  /** Os dois saem juntos: um ocupa o lugar do outro. */ trocarDeLugar: (a: string, b: string) => void;
  /** O que pode ficar entre quem ataca e o alvo. */ objetos: readonly ObjetoDaCena[];
  segmentos: readonly Segmento[]; /** O que segura gás, som e estilhaço. */ segmentosDoAr: readonly Segmento[]; portas: readonly PortaNoMapa[]; usarPorta: (id: string, estado: EstadoPorta) => void;
  /** Só na tela do narrador. */ dispositivos: readonly Dispositivo[]; onAviso: (texto: string) => void;
  /** Sem combate: quem vai agir, já com a ficha a caminho. */ aquecer?: string | null; /** Sem combate: o que se escolheu no anel. */ faz?: "atacar" | "conjurar" | "item" | "acoes" | "alvo"; /** No fim do cartão do alvo; `undefined` = ele não tem retrato. */ verRetrato: (id: string) => (() => void) | undefined; /** Sem combate: largou o ataque ou já atacou. */ onParar?: () => void;
  /** Narrador, sem combate. */ onComecar?: (ids: string[]) => void;
  /** Quem desenha os ataques no mapa. */ ataques: RefObject<PintorDoCombate | null>; /** Todo token que esta pessoa sabe que está na cena, à vista ou no escuro. */ corpos: ReadonlyMap<string, NoMapa>;
}) {
  const { trilha, alvo, onAlvo, planejar } = p, fora = ehFora(trilha), conjurando = fora && p.faz === "conjurar", idDeQuem = p.emAcao?.id ?? (fora ? p.aquecer : null);
  const token = idDeQuem ? p.tokenPorId.get(idDeQuem) : undefined;
  const recursos = useRecursosDoToken(p.campaignId, token?.id ?? null, trilha.rodada, p.onErro);
  const canto = p.noCanto ?? (token && recursos.dados ? { token, dados: recursos.dados, mudar: recursos.mudar } : null);

  // ── Armas, magias e itens de quem age ─────────────────────────────
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const { campaignId, buscarCatalogos, onErro } = p;
  useEffect(() => { let vale = true; void buscarCatalogos(campaignId).then((c) => { if (vale) setCatalogos(c); }); return () => { vale = false; }; }, [campaignId, buscarCatalogos]);
  // Conteúdo publicado na campanha no meio da sessão entra sem recarregar.
  useEffect(() => ouvirCatalogos(campaignId, setCatalogos), [campaignId]);
  const personagem = recursos.dados?.canControl && token?.characterId ? recursos.dados.character : undefined;
  /** Sem combate, o recibo da última recarga fica aqui, para o Desfazer. */
  const [recibo, setRecibo] = useState<{ de: string; recarga: ReciboDeRecarga } | null>(null);
  /** Sem combate, as condições de quem age vêm da ficha; a Postura, os bônus e quem ele segura vêm da trilha. */
  const emAcao: Participante | null = useMemo(() => {
    if (!fora || !p.emAcao) return p.emAcao;
    const estado = personagem ? espelhar(ESTADO_LIMPO, espelhoDaFicha(personagem, recursos.dados?.resources.pe?.max ?? 1), p.emAcao.lado === "pj", 0).estado : p.emAcao.estado;
    return { ...p.emAcao, estado: { ...estado, postura: p.emAcao.estado.postura, marcas: p.emAcao.estado.marcas, agarra: p.emAcao.estado.agarra, caidas: p.emAcao.estado.caidas, recarga: recibo?.de === p.emAcao.id ? recibo.recarga : null } };
  }, [fora, p.emAcao, personagem, recursos.dados, recibo]);
  const { caidas, naMao } = emAcao?.estado ?? ESTADO_LIMPO;
  const projeteis = JSON.stringify(emAcao ? projeteisDe(trilha.efeitos, emAcao.id, emAcao.aberto) : {});
  const daFicha: Arsenal | null = useMemo(() => {
    const a = personagem && catalogos ? montarArsenal(personagem, catalogos, { caidas, naMao, projeteis: JSON.parse(projeteis) as Record<string, number> }) : null;
    // Sem combate, cada fatia do anel mostra só o que é dela, e ninguém reage com magia.
    return a && fora ? { ...a, magias: conjurando || p.faz === "alvo" ? a.magias.filter((o) => o.magia?.uso !== "reacao") : [], ...(p.faz === "item" ? {} : { acessoRapido: [], mochila: [] }) } : a;
  }, [personagem, catalogos, caidas, naMao, projeteis, fora, conjurando, p.faz]);
  /** A ordem dos atalhos vale na hora; a ficha alcança depois. */
  const [ordem, setOrdem] = useState<{ de: string; chaves: string[] } | null>(null), donoDaOrdem = token?.characterId ?? null;
  const arsenal: Arsenal | null = useMemo(() => (daFicha && ordem && ordem.de === donoDaOrdem ? { ...daFicha, ordem: ordem.chaves } : daFicha), [daFicha, ordem, donoDaOrdem]);
  const leitura: Leitura | null = useMemo(() => (!arsenal || !catalogos || !donoDaOrdem ? null : {
    catalogos,
    onAtalho: (o, vaga) => {
      const chaves = porNoAtalho(atalhosDaBarra(arsenal).map((x) => x.chave), o.chave, vaga), antes = ordem;
      setOrdem({ de: donoDaOrdem, chaves });
      void guardarAtalhosAction(campaignId, donoDaOrdem, chaves).catch(() => null).then((r) => { if (!r?.ok) { setOrdem(antes); onErro(r?.erro ?? "Falha de rede: o atalho não foi guardado."); } });
    },
    onChat: async (o) => {
      const r = await (o.icone.magia ? enviarMagiaAoChatAction(campaignId, o.opcaoId, donoDaOrdem) : enviarItemAoChatAction(campaignId, o.itemSlug!, donoDaOrdem)).catch(() => null);
      if (!r?.ok) onErro(r?.erro ?? "Falha de rede: a descrição não foi enviada.");
      return !!r?.ok;
    },
  }), [arsenal, catalogos, donoDaOrdem, ordem, campaignId, onErro]);

  // ── O X da faixa ─────────────────────────────────────────────────
  const [guardadas, setGuardadas] = useState<ReadonlyMap<string, Guardada>>(new Map()), [naFrente, setNaFrente] = useState<string | null>(null);
  const [encerradas, setEncerradas] = useState<readonly AbaEncerrada[]>([]), esquecerEncerrada = useCallback((chave: string) => setEncerradas((l) => l.filter((x) => x.chave !== chave)), []);
  const guardar = (chave: string, como: Guardada) => { setGuardadas((m) => new Map(m).set(chave, como)); setNaFrente((n) => (n === chave ? null : n)); };

  const daqui = useRef(p);
  daqui.current = p;
  /** Leva alguém a um ponto pelo caminho livre, sem gastar nada. */
  const pousar = (id: string, destino: PontoAxial) => { const c = daqui.current.planejar(id, destino); if (c && c.metros > 0) daqui.current.empurrar(id, c); };

  // ── Ataque e defesa ──────────────────────────────────────────────
  const tela = useTroca({ campaignId, sceneId: p.sceneId, trilha, narrador: p.narrador, podeComandar: p.podeComandar, onErro: p.onErro, canal: p.canal, escolhaDoDado: p.escolhaDoDado, guardadas, naFrente,
    noMeio: (deId, ateId, desde) => {
      const de = desde ?? p.lugarDe(deId)?.centro, ate = p.lugarDe(ateId)?.centro, o = de && ate ? objetoEntre(de, ate, p.objetos) : null;
      return o ? { grau: o.grau, objeto: { id: o.id, nome: o.nome, grande: o.grande }, colado: coladoEm(ate!, o) } : { grau: 0, objeto: null };
    },
    empurrao: (t, a) => {
      const id = a.alvo.tokenId, de = t.quique?.ponto ?? daqui.current.lugarDe(t.atacante.tokenId)?.centro, onde = daqui.current.lugarDe(id)?.centro;
      if (!de || !onde) return null;
      const fim = pararNaParede(onde, destinoDoEmpurrao(onde, de, METROS_DO_EMPURRAO, false), METROS_DO_EMPURRAO, daqui.current.segmentos), c = fim.metros > 0 ? daqui.current.planejar(id, fim.ponto) : null;
      const para = c?.pontos.at(-1) ?? onde;
      return { caminho: { de: onde, para, metros: Math.min(METROS_DO_EMPURRAO, metrosEntre(onde, para)) }, ir: () => { if (c) daqui.current.empurrar(id, c); } };
    },
    // Só volta quem continua onde o golpe deixou.
    desempurrar: (id, { de, para, metros }) => { const agora = daqui.current.lugarDe(id)?.centro; if (metros > 0 && agora && metrosEntre(agora, para) < 0.3) pousar(id, de); } });
  const { tokenPorId, lugarDe, segmentos, dispositivos, onAviso } = p;
  const centroDe = (id: string) => lugarDe(id)?.centro ?? null;
  /** Leva alguém até um ponto, parando na parede. */
  const levar = (id: string, destino: PontoAxial, max: number) => {
    const de = daqui.current.lugarDe(id)?.centro, fim = de && pararNaParede(de, destino, max, daqui.current.segmentos), c = fim && fim.metros > 0 ? daqui.current.planejar(id, fim.ponto) : null;
    if (c) daqui.current.empurrar(id, c);
    return !!c;
  };
  /** De onde saiu quem o Arsenal moveu, para o Desfazer trazer de volta. */
  const antesDoArsenal = useRef(new Map<string, { id: string; de: PontoAxial }>());
  /** Quem está dentro de uma área, à vista desta tela. */
  const dentroDe = (l: Parameters<typeof dentroDoLugar>[1]) => [...tokenPorId.keys()].filter((id) => { const c = centroDe(id); return !!c && dentroDoLugar(c, l); });
  const explosaoEm = (c: PontoAxial) => { const lugar = areaDaMagia({}, c, "circulo", 2, daqui.current.segmentosDoAr); return { lugar, atingidos: dentroDe(lugar) }; };
  const conj = useConjuracao({
    campaignId, sceneId: p.sceneId, trilha, narrador: p.narrador, mesa: tela.mesa, meu: tela.meu, tokenPorId, lugarDe, onErro: p.onErro, onAviso, guardadas, naFrente,
    explosaoEm, tirarEfeito: (id) => daqui.current.comandar({ t: "tirarEfeito", efeitoId: id }),
    desvaler: (c) => { const x = antesDoArsenal.current.get(c.id); if (x) { antesDoArsenal.current.delete(c.id); pousar(x.id, x.de); } },
    dispositivosPerto: (c, raio) => dispositivos.filter((d) => pertoDe(d.c, c, raio)),
    valer: (c) => {
      if (!funcionou(c)) return;
      if (c.magia === TROCA && c.tipo === "conjurar" && c.juntos?.length === 2) {
        daqui.current.trocarDeLugar(c.juntos[0], c.juntos[1]);
        return;
      }
      if (c.porta) daqui.current.usarPorta(c.porta.id, c.porta.abrir ? "aberta" : "fechada");
      const m = magiaDoCombate(c.magia), move = m?.vertente !== VERTENTE_DO_ARSENAL ? null : c.magia === ANCORAR ? c.de.tokenId : c.para?.tokenId, antes = move && daqui.current.lugarDe(move)?.centro;
      if (move && antes) antesDoArsenal.current.set(c.id, { id: move, de: antes });
      if (c.magia === ANCORAR) { if (c.destino && c.metros) levar(c.de.tokenId, c.destino, c.metros); return; }
      const metros = c.fim?.metros ?? 0, de = daqui.current.lugarDe(c.de.tokenId)?.centro, alvo = c.para && daqui.current.lugarDe(c.para.tokenId)?.centro;
      if (!c.para || !metros || !alvo) return;
      if (c.destino) levar(c.para.tokenId, c.destino, metros);
      else if (de) levar(c.para.tokenId, destinoDoEmpurrao(alvo, de, metros, c.escolha === 1 || !!m?.puxa), metros);
    },
  });
  // Atração da Manada: a mesa do narrador leva quem gastou o primeiro PA para perto da fonte; o Desfazer do turno traz de volta.
  const puxados = useRef<Map<string, { rodada: number; de: PontoAxial | null }> | null>(null);
  useEffect(() => {
    if (!p.narrador) return;
    const antes = puxados.current, agora = new Map<string, { rodada: number; de: PontoAxial | null }>();
    for (const q of trilha.participantes) {
      if (q.estado.puxado !== trilha.rodada) continue;
      const tinha = antes?.get(q.id);
      if (!antes || tinha?.rodada === trilha.rodada) { agora.set(q.id, tinha ?? { rodada: trilha.rodada, de: null }); continue; }
      const e = manadaEm(trilha.efeitos, q.id), de = daqui.current.lugarDe(q.id), fonte = e?.quem ? daqui.current.lugarDe(e.quem) : null;
      agora.set(q.id, { rodada: trilha.rodada, de: de?.centro ?? null });
      if (!de || !fonte) continue;
      // Com alguém ao lado da fonte, para no primeiro lugar livre do caminho.
      for (let m = Math.max(1, de.raio + fonte.raio); m < metrosEntre(de.centro, fonte.centro); m++) if (levar(q.id, adiante(fonte.centro, de.centro, m), andarDe(q))) break;
    }
    for (const [id, x] of antes ?? []) if (x.rodada === trilha.rodada && !agora.has(id) && x.de) pousar(id, x.de);
    puxados.current = agora;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `levar` e `pousar` leem a mesa pelo ref
  }, [p.narrador, trilha]);
  /** O que está valendo na cena, com as minas e cargas que só esta pessoa conhece. */
  const efeitosNaMesa = useMemo(() => (conj.escondidos.length ? [...trilha.efeitos, ...conj.escondidos] : trilha.efeitos), [trilha.efeitos, conj.escondidos]);
  /** De onde saiu quem foi empurrado, para poder voltar. */
  const antesDoEmpurrao = useRef(new Map<string, PontoAxial>());
  const prova = useProva({
    campaignId, sceneId: p.sceneId, trilha, narrador: p.narrador, mesa: tela.mesa, meu: tela.meu, onErro: p.onErro,
    valer: (x) => {
      const c = x.caminho, volta = x.para && antesDoEmpurrao.current.get(x.id);
      if (x.desfeita || x.cancelada) {
        if (c && (x.acao === "esconder" || x.fim)) pousar(x.de.tokenId, c.origem);
        if (volta) pousar(x.para!.tokenId, volta);
        return;
      }
      if (c && x.acao !== "esconder") pousar(x.de.tokenId, conseguiu(x) ? c.destino : c.metade);
      const metros = x.fim?.metros ?? 0, de = daqui.current.lugarDe(x.de.tokenId)?.centro, alvo = x.para && daqui.current.lugarDe(x.para.tokenId)?.centro;
      if (!metros || !de || !alvo) return;
      antesDoEmpurrao.current.set(x.id, alvo);
      levar(x.para!.tokenId, destinoDoEmpurrao(alvo, de, metros, false), metros);
    },
  });
  const [feitico, setFeitico] = useState<Feitico | null>(null), [marcado, setMarcado] = useState<Marcado | null>(null), [trazido, setTrazido] = useState<AcoesDoCartao["trazido"]>(null);
  const [desenhadas, setDesenhadas] = useState<ReadonlySet<string>>(new Set());
  const [recolhida, setRecolhida] = useState<string | null>(null);
  /** Arma escolhida pelo atalho, à espera do alvo; `""` = o alvo primeiro, a arma depois. */
  const [comArma, setComArma] = useState<string | null>(null);
  const [apontado, setApontado] = useState<string | null>(null);

  // ── Relógio do narrador ───────────────────────────────────────────
  const [anterior, setAnterior] = useState<EstadoTrilha | null>(null);
  const avancar = () => {
    if (trilha.janela === "lentos" || trilha.modo === "emboscada") {
      const falta = pendenteNoFim(trilha.participantes, trilha.rodada, []);
      if (!trilha.fim && falta.efeitos.length + falta.testes.length > 0) { p.comandar({ t: "abrirFim" }); return; }
      setAnterior(trilha); p.comandar({ t: "rodada" }); }
    else p.comandar({ t: "lentos" });
  };
  const daParaVoltar = anterior && anterior.rodada === trilha.rodada - 1 ? anterior : null;
  const voltar = trilha.fim ? () => p.comandar({ t: "fecharFim" }) : trilha.janela === "lentos" ? () => p.comandar({ t: "rapidos" })
    : daParaVoltar ? () => { p.voltarPara(daParaVoltar); setAnterior(null); } : undefined;

  // ── Colapso e fim da rodada ───────────────────────────────────────
  const [resolvendo, setResolvendo] = useState(false);
  useEffect(() => setResolvendo(false), [p.sceneId]);
  const { lancar } = tela.mesa, corDoDano = "#ff5f74";
  const [escolhaDoColapso, setEscolhaDoColapso] = useState<EscolhaDoColapso | null>(null);
  useEffect(() => setEscolhaDoColapso(null), [p.sceneId, trilha.rodada]);
  /** Magistas rolam os dois dados; só há o que escolher quando o de Sobrecarga salva o que o Normal perdeu. */
  const testarColapso = async (quem: Participante, q: Queda, forca: number) => {
    if (resolvendo) return;
    setResolvendo(true);
    try {
      const ficha = quem.lado === "pj" ? (await readSelectedTokenHudAction({ campaignId, tokenId: quem.id }).catch(() => null))?.data?.character ?? null : null, magista = !!ficha && ehMagista(ficha);
      const [dado, outro] = await lancar(dadosDoTeste(magista), corDoDano, forca, "public", { mao: quem.id });
      const passa = (d: number) => !!testarQueda(q, d, trilha.rodada).teste?.passou;
      if (ficha && outro !== undefined && !passa(dado) && passa(outro)) { setEscolhaDoColapso({ id: quem.id, dim: q.dim, normal: dado, sobrecarga: outro, ficha }); return; }
      await p.pelaFicha((onde) => testarColapsoAction({ ...onde, tokenId: quem.id, dim: q.dim, dado }));
    } finally { setResolvendo(false); }
  };
  const escolherNoColapso = async (usar: boolean) => {
    const x = escolhaDoColapso;
    if (!x || resolvendo) return;
    setResolvendo(true);
    try {
      const n = usar ? d4DoProximoPonto(x.ficha, limiteSobrecarga(x.ficha)) : 0, d4 = n ? await lancar(Array.from({ length: n }, () => ({ lados: 4, brasa: true as const })), "#ff8a1f", 0.4, "public", { mao: x.id }) : [];
      await p.pelaFicha((onde) => testarColapsoAction({ ...onde, tokenId: x.id, dim: x.dim, dado: usar ? x.sobrecarga : x.normal, sobrecarga: usar ? { d4 } : null }));
      setEscolhaDoColapso(null);
    } finally { setResolvendo(false); }
  };
  /** Todos os dados do fim da rodada de uma vez; quem falha no teste do veneno rola o dano em seguida. */
  const resolverFim = async () => {
    if (resolvendo) return;
    setResolvendo(true);
    try {
      const { efeitos } = pendenteNoFim(trilha.participantes, trilha.rodada, trilha.fim ?? []), venenos = efeitos.filter((x) => x.slug === "envenenado"), outros = efeitos.filter((x) => x.slug !== "envenenado");
      const bonus = await Promise.all(venenos.map(async (x) => {
        const c = (await readSelectedTokenHudAction({ campaignId, tokenId: x.id }).catch(() => null))?.data?.character, e = trilha.participantes.find((q) => q.id === x.id)!.estado;
        return Math.trunc(c?.atributos.corpo ?? 0) + Math.trunc(c?.pericias.vigor ?? 0) + ajustesDoTeste(e, { pericia: "vigor", rodada: trilha.rodada }).reduce((s, a) => s + a.valor, 0);
      }));
      const { saoMagistas, escolher } = p.escolhaDoDado, sao = await saoMagistas(venenos.map((x) => x.id)), doTeste = sao.flatMap((m) => maoDoTeste("#9fb4c7", m));
      const primeira = await lancar([...doTeste, ...outros.map((x) => ({ lados: dadoDoFim(x.slug, x.nivel) }))], corDoDano, 0.4);
      await escolher(paresDe(sao, primeira), async (pares): Promise<ComEscolha> => {
        for (const [i, x] of venenos.entries()) {
          const e = aEscolher(pares[i], { vez: i, quem: { tokenId: x.id, nome: p.tokenPorId.get(x.id)?.nome ?? "" }, soma: bonus[i], muda: (t) => t >= CD_DO_VENENO });
          if (e) return pedirEscolha(e);
        }
        const falhou = venenos.filter((_, i) => pares[i].dado + bonus[i] < CD_DO_VENENO), segunda = falhou.length ? await lancar(falhou.map((x) => ({ lados: dadoDoFim("envenenado", x.nivel) })), corDoDano, 0.4) : [];
        const rolagens = [
          ...venenos.map((x, i) => ({ id: x.id, slug: x.slug, teste: pares[i].dado, dado: segunda[falhou.indexOf(x)] ?? null })),
          ...outros.map((x, i) => ({ id: x.id, slug: x.slug, teste: null, dado: primeira[doTeste.length + i] })),
        ];
        let feito = false;
        await p.pelaFicha(async (onde) => { const r = await resolverFimAction({ ...onde, rolagens }); feito = r.ok; return r; });
        return { ok: feito };
      });
    } finally { setResolvendo(false); }
  };
  const noBlackout = (id: string) => { const c = p.lugarDe(id)?.centro; return !!c && trilha.efeitos.some((e) => e.magia === BLACKOUT && e.lugar && metrosEntre(c, e.lugar.c) <= e.lugar.tam); };
  const corpoDe = (id: string) => (id === emAcao?.id ? emAcao : trilha.participantes.find((q) => q.id === id))?.estado ?? null;
  const etiquetasEm = (id: string): Etiqueta[] => { const e = corpoDe(id); return e ? etiquetasDe(id, e, trilha.rodada, (x) => p.tokenPorId.get(x)?.nome ?? null) : []; };
  const sinaisDe = (id: string) => {
    const e = corpoDe(id), t = p.tokenPorId.get(id), slugs = e ? Object.keys(e.cond) : [...(t?.condicoes ?? [])];
    return [...slugs.map((s) => ({ chave: s, icone: <IconeDaCondicao slug={s} tam={11} traco={2.3} />, nome: `${s === "inconsciente" && e ? nomeSemSentidos(e) : CONDICOES[s as CondicaoSlug]?.rotulo ?? s}${(e?.cond[s] ?? 1) > 1 ? ` ${e!.cond[s]}` : ""}` })),
      ...etiquetasEm(id).map((x) => ({ chave: x.id, icone: <IconeDaEtiqueta e={x} tam={11} traco={2.3} />, nome: x.nome }))];
  };
  /** Quem poderia notar: todos do outro lado que ainda estão de pé. */
  const quemPodeVer = (id: string) => { const lado = trilha.participantes.find((q) => q.id === id)?.lado; return trilha.participantes.filter((q) => (q.lado === "pj") !== (lado === "pj") && !estaForaDeAcao(q.estado)).map((q) => q.id); };
  const quedaDe = (id: string) => { const e = corpoDe(id); return e ? quedasDe(e).filter((q) => q.marcador && !q.fim) : []; };

  // ── Menu e movimento armado ───────────────────────────────────────
  const [previa, setPrevia] = useState<FormaDeMover>("andar");
  const [armado, setArmado] = useState<Movimento | null>(null);
  const [ponteiro, setPonteiro] = useState<{ x: number; y: number } | null>(null);
  const idEmAcao = emAcao?.id ?? null;
  useEffect(() => { setArmado(null); setPonteiro(null); setComArma(null); setApontado(null); setFeitico(null); setMarcado(null); }, [idEmAcao]);
  const caido = !!emAcao && estaForaDeAcao(emAcao.estado) && !acaoSemCusto(trilha, emAcao.id);
  const noChao = !!alvo && !alvo.tokenId;
  // Só recalcula quando o menu abre em outro ponto ou quem age muda de lugar.
  const [caminho, setCaminho] = useState<CaminhoPlanejado | null>(null);
  /** Manobrar, Esconder-se ou Saltar armados, que chegaram ao ponto e pedem o teste. */
  const [formaNoChao, setFormaNoChao] = useState<FormaDeMover | null>(null), armadaRef = useRef(formaNoChao);
  armadaRef.current = formaNoChao;
  const planejarRef = useRef(planejar);
  planejarRef.current = planejar;
  useEffect(() => {
    setPrevia(armadaRef.current ?? "andar");
    setCaminho(noChao && idEmAcao ? planejarRef.current(idEmAcao, alvo!.ponto) : null);
  }, [alvo, noChao, idEmAcao]);

  const fechar = useCallback(() => onAlvo(null), [onAlvo]);
  const largar = useCallback(() => { setArmado(null); setPonteiro(null); }, []);
  /** Enlace: o marcador que a pessoa está pondo no mapa. */
  const [marcando, setMarcando] = useState<string | null>(null), largarMarcador = useCallback(() => { setMarcando(null); setApontado(null); }, []);
  const saldo = emAcao ? paDaProximaAcao(trilha, emAcao) : 0;
  const livre = trilha.modo === "tregua", bolso = { saldo, livre, fora };

  const abrirNoToken = useCallback((id: string) => {
    const l = p.lugarDe(id), tela = l && p.naTela(l.centro);
    if (l && tela) onAlvo({ tokenId: id, ponto: l.centro, tela, toque: tela });
  }, [p, onAlvo]);
  /** Sem combate não há lados: quem se aponta é o alvo. */
  const doOutroLado = (id: string) => { const t = p.tokenPorId.get(id); return !!t && !!emAcao && id !== emAcao.id && (fora || (t.lado === "pj") !== (emAcao.lado === "pj")); };
  /** Quem esta opção pode ter como alvo: magia de apoio serve em si e no próprio lado. */
  const opcaoDe = (chave: string | null) => (chave && arsenal ? comMira(arsenal).find((o) => o.chave === chave) ?? null : null);
  const podeReceber = (chave: string | null, id: string) => {
    const m = opcaoDe(chave)?.magia;
    if (!m || m.ataque) return doOutroLado(id);
    return !!emAcao && p.tokenPorId.has(id) && !(m.soOutro && id === idEmAcao) && (m.uso === "apoio" || (m.uso === "alvo" && (id !== idEmAcao || serveAoAliado(m))));
  };
  /** Ataque pelo atalho ou pela barra: com alvo, abre nele; sem, espera a pessoa apontar. */
  const [arma, setArma] = useState<string | null>(null), /** Onde o ataque aberto no cartão passa do alcance eficaz. */ [eficaz, setEficaz] = useState<number | null>(null);
  const prepararAtaque = (chave: string) => {
    const id = [alvo?.tokenId, p.marcado].find((x): x is string => !!x && podeReceber(chave, x));
    const o = opcaoDe(chave);
    setArma(chave || null); setArmado(null); setPonteiro(null); setTrazido(null); setFeitico(null);
    if (id) { setComArma(null); if (alvo?.tokenId !== id) abrirNoToken(id); return; }
    fechar(); setComArma(chave);
    if (o?.magia) setFeitico(novoFeitico(o, preparoInicial(o.magia, o.magia.naVertente)));
  };
  const largarArma = useCallback(() => { setComArma(null); setApontado(null); setArma(null); setFeitico(null); }, []);
  const tokenEm = (x: number, y: number): string | null => {
    const q = p.paraPonto(x, y);
    if (!q) return null;
    let perto: { id: string; d: number } | null = null;
    for (const id of p.tokenPorId.keys()) {
      const l = p.lugarDe(id), c = l && p.naTela(l.centro);
      if (!c) continue;
      const d = Math.hypot(c.x - x, c.y - y);
      if (d <= folgaDe(id) * 1.15 && (!perto || d < perto.d)) perto = { id, d };
    }
    return perto?.id ?? null;
  };
  const alvoAberto = alvo?.tokenId ?? null;
  useEffect(() => { if (alvoAberto) return; setTrazido(null); setArma((a) => (comArma === null ? null : a)); }, [alvoAberto, comArma]);
  const pedidoVisto = useRef(p.pedidoDeAtaque.n), prepararRef = useRef(prepararAtaque);
  prepararRef.current = prepararAtaque;
  useEffect(() => { if (pedidoVisto.current !== p.pedidoDeAtaque.n) { pedidoVisto.current = p.pedidoDeAtaque.n; prepararRef.current(p.pedidoDeAtaque.arma); } }, [p.pedidoDeAtaque]);
  // ── Conjurar, Usar item e Ações pelo anel ou pelo teclado: abrem ao lado de quem age ──
  const [lista, setLista] = useState(false), [itens, setItens] = useState<{ chave: string | null; para: string | null } | null>(null), telaVista = useRef(p.pedidoDeTela.n), abrirEmSi = useRef(() => {}), [noPonto, setNoPonto] = useState<(PontoDaProva & { ancora: { x: number; y: number } }) | null>(null);
  /** Escolhido na ficha: espera as armas e magias de quem age chegarem. */
  const [daEscolha, setDaEscolha] = useState<PedidoDaFicha | null>(null), /** A ação que o cartão do próximo alvo já abre. */ [provaPedida, setProvaPedida] = useState<AcaoDaProva | null>(null), /** A parte em que o cartão de quem age abre. */ [parteInicial, setParteInicial] = useState<ParteDoCartao | null>(null), [escolhaDaFicha, setEscolhaDaFicha] = useState<EscolhaDaFicha>({});
  abrirEmSi.current = () => { if (idEmAcao) abrirNoToken(idEmAcao); };
  useEffect(() => {
    if (telaVista.current === p.pedidoDeTela.n) return;
    telaVista.current = p.pedidoDeTela.n;
    const { faz, pedido } = p.pedidoDeTela, deMagia = pedido?.faz === "opcao" && pedido.chave.startsWith("magia:"), deItem = pedido?.faz === "opcao" && pedido.chave.startsWith("item:"), daArma = pedido?.faz === "opcao" && pedido.chave.startsWith("arma:") ? pedido.chave : null;
    fechar(); setArmado(null); setPonteiro(null); setComArma(null); setApontado(null); setTrazido(null); setArma(null); setFeitico(null); setMarcado(null); setLista(faz === "conjurar" || deMagia); setItens(faz === "item" || deItem ? { chave: null, para: null } : null); setDaEscolha(faz === "ficha" && !daArma ? pedido ?? null : null); setProvaPedida(null); setParteInicial(null); setNoPonto(faz === "ponto" ? p.pedidoDeTela.ponto ?? null : null);
    if (faz === "acoes") abrirEmSi.current();
    if (daArma) prepararRef.current(daArma);
  }, [p.pedidoDeTela, fechar]);
  useEffect(() => { if (alvoAberto || comArma !== null) return; setProvaPedida(null); setParteInicial(null); }, [alvoAberto, comArma, provaPedida, parteInicial]);
  // Sem combate, quem ataca ou conjura só age enquanto escolhe e aponta.
  const escolhendo = comArma !== null || !!alvo || lista || !!itens || !!feitico || !!armado || !!noPonto, mirou = useRef(false), pararRef = useRef(p.onParar);
  pararRef.current = p.onParar;
  useEffect(() => {
    if (!fora || !idEmAcao) { mirou.current = false; return; }
    if (escolhendo) { mirou.current = true; return; }
    if (mirou.current) { mirou.current = false; pararRef.current?.(); }
  }, [fora, idEmAcao, escolhendo]);
  const meuLutador = emAcao ? { tokenId: emAcao.id, characterId: token?.characterId ?? null, nome: emAcao.nome, pn: emAcao.lado === "pn" } : null;
  const usarMagia = (o: Opcao, alvoId?: string, disp?: Dispositivo) => {
    const m = o.magia!;
    setLista(false); setTrazido(null); setMarcado(null); setArmado(null); setPonteiro(null); setComArma(null); setArma(null); setFeitico(null);
    if (m.uso === "movimento") { fechar(); setArmado({ forma: "magia", caminho: null, magia: o }); return; }
    if (m.uso === "reacao" && m.slug !== CONTRAVETOR) { fechar(); onAviso(`${m.nome} aparece na faixa ${m.slug === HESITACAO || m.slug === PACOTE || m.slug === USURPACAO ? "da ação" : "do ataque"}`); return; }
    const novo = novoFeitico(o, { ...preparoInicial(m, m.naVertente), ...(disp && m.onde === "sonda" ? { escolha: 1 } : {}) }, { ...(disp ? { centro: disp.c, disp, pronto: true } : {}), gente: m.onde === "gente" && !m.varios ? [emAcao!.id] : [] });
    if (doArsenalNoMapa(o)) {
      // Clicado no cartão de alguém: a mira já vai para essa pessoa.
      const x: Preparo = { ...novo.x, arma: o.opcaoId, escolha: ehInstalado(m.slug) && emAcao!.lado === "pn" ? ESCONDIDA : 0 }, c = alvoId ? centroDe(alvoId) : null, eu = centroDe(emAcao!.id), l = c && eu && !ehInstalado(m.slug) ? mirar(m, x, eu, c, null, 0, [], segmentos, p.segmentosDoAr) : null;
      fechar(); setFeitico({ ...novo, x, ...(l && !l.fora ? { centro: c, pronto: true } : {}) });
      return;
    }
    if (m.uso !== "alvo" && m.uso !== "apoio") { fechar(); setFeitico(novo); return; }
    if (alvoId && podeReceber(o.chave, alvoId)) { setArma(o.chave); if (alvo?.tokenId !== alvoId) abrirNoToken(alvoId); return; }
    // Aberto no próprio token, uma magia contra os outros ainda espera o alvo.
    const jaMarcado = [alvo?.tokenId !== idEmAcao ? alvo?.tokenId : null, p.marcado].find((x): x is string => !!x && podeReceber(o.chave, x));
    if (jaMarcado) { setArma(o.chave); if (alvo?.tokenId !== jaMarcado) abrirNoToken(jaMarcado); return; }
    fechar(); setFeitico(novo); setComArma(o.chave); setArma(o.chave);
  };
  /** O "+" das peças danificadas: o Consertar de quem está agindo, já na armadura. */
  const consertar = emAcao && arsenal ? [...arsenal.magias, ...arsenal.acessoRapido].find((q) => q.magia?.slug === "material_consertar") ?? null : null;
  /** O Reparar do Kit de Reparo de quem está agindo, na armadura ou no escudo de `alvoId`. */
  const repararEm = (alvoId: string): Reparar | undefined => {
    const kit = emAcao && arsenal?.kitDeReparo, a = emAcao && p.lugarDe(emAcao.id), b = p.lugarDe(alvoId);
    if (!emAcao || !kit) return undefined;
    const longe = alvoId !== emAcao.id && !!a && !!b && metrosEntre(a.centro, b.centro) - a.raio - b.raio > 1.05;
    const motivo = longe ? `${p.tokenPorId.get(alvoId)?.nome ?? "O alvo"} não está ao lado` : undefined;
    return { pa: kit.pa, falta: !livre && kit.pa > saldo, usos: kit.usos, motivo, fazer: (oQue) => { fechar(); void prova.tentar({ deTokenId: emAcao.id, acao: "reparar", paraTokenId: alvoId, reparo: { oQue }, magista: arsenal!.magista }, 0.5); } };
  };
  const consertarEm = (alvoId: string) => {
    if (!consertar?.magia) return;
    usarMagia(consertar, alvoId);
    setTrazido({ chave: consertar.chave, x: { ...preparoInicial(consertar.magia, consertar.magia.naVertente), escolha: 1 } });
  };
  const usarItem = (o: Opcao, alvoId: string, jaSacado = false) => {
    const id = emAcao!.id;
    fechar(); setItens(null);
    if (!fora && doArsenalNoMapa(o)) { usarMagia(o); return; }
    void (async () => {
      // Sem combate não há PA a cobrar.
      if (o.saque && !jaSacado && !fora) await p.pelaFicha((onde) => sacarAction({ ...onde, tokenId: id, itemId: o.opcaoId, usar: true }));
      p.onUsarItem(id, o, alvoId);
    })();
  };
  const usar = (o: Opcao, alvoId?: string) => {
    setLista(false); setItens(null);
    // No combate, o explosivo pede onde cair.
    if (o.categoria === "item" && (fora || !doArsenalNoMapa(o))) { fechar(); setComArma(null); setArma(null); setFeitico(null); setItens({ chave: o.chave, para: alvoId ?? null }); return; }
    if (o.magia && !o.golpe) { usarMagia(o, alvoId); return; }
    if (o.golpe) { prepararAtaque(o.chave); return; }
    const ferido = o.apoio && /PV/.test(o.efeito ?? "") ? semRecuperar(trilha.efeitos, alvoId ?? emAcao!.id) : null;
    if (ferido) { onAviso(`Ferida Persistente: ${p.tokenPorId.get(ferido.em!)?.nome ?? "O alvo"} não recupera PV`); return; }
    fechar();
    p.onUsar(emAcao!.id, o, alvoId);
  };

  const abrirRef = useRef(abrirNoToken);
  abrirRef.current = abrirNoToken;
  /** Escolhendo no mapa para onde o disparo desvia: Enter não encerra o turno. */
  const desviando = !!tela.troca && quemDesvia(tela.troca).length > 0 && tela.meu(tela.troca.atacante);
  const ocupado = !!alvo || !!armado || comArma !== null || !!feitico || !!marcado;
  useEffect(() => {
    if (!idEmAcao || ocupado || desviando) return;
    const tecla = (e: KeyboardEvent) => {
      // O campo que grava no Enter já perdeu o foco quando a tecla chega aqui: vale também onde ela foi apertada.
      const foco = document.activeElement as HTMLElement | null, de = e.target as HTMLElement | null;
      if (e.key !== "Enter" || e.defaultPrevented || e.repeat || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"]') || elementoEhEditavel(foco) || elementoEhEditavel(de) || foco?.closest("button, a, [role=dialog], [role=menu]")) return;
      e.preventDefault();
      abrirRef.current(idEmAcao);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [idEmAcao, ocupado, desviando]);

  // ── Conjurar ──────────────────────────────────────────────────────
  const conjurar = (o: Opcao, x: Preparo, forca: number, mais: Partial<PedidoDaMagia> = {}, surtos = surtosDoPreparo(o.magia!, x, livre)) => conj.conjurar({
    ...(pontosDos(surtos).length ? { surtos, d4DosSurtos: d4DosSurtos(personagem, surtos), impacto: surtos.impacto ? impactoNaMagia(o.magia!, x.escolha, x.noObjeto, personagem) : null } : {}),
    deTokenId: emAcao!.id, magia: o.magia!.slug, escolha: x.escolha, nivel: x.nivel, esferas: o.magia!.slug === ESFERAS ? x.esferas : null, arma: x.arma, quantidade: x.quantidade, quem: x.quem, emVolta: x.emVolta, emObjeto: x.noObjeto && o.magia!.slug !== ESFERAS, protegido: x.protegido, ...(x.carga ? { carga: true } : {}), ...(x.ajuste ? { ajuste: x.ajuste } : {}), ...mais,
  }, forca);
  const orbe = emAcao ? valeEm(trilha.efeitos, emAcao.id, ESFERAS) : null;

  const aliados = !emAcao ? [] : [...p.tokenPorId.values()].flatMap((t) => { const l = !doOutroLado(t.id) ? p.lugarDe(t.id) : null; return l && p.metrosAte(emAcao.id, l.centro) <= 10 ? [{ id: t.id, nome: t.nome }] : []; }).sort((a, b) => Number(b.id === emAcao.id) - Number(a.id === emAcao.id));
  const recursosDele = personagem?.recursos_atuais;
  /** Quem age está no arco das costas de `id`. */
  const deTras = (id: string) => { const a = emAcao && centroDe(emAcao.id), b = centroDe(id), m = a && b && { a: paraMundo(a), b: paraMundo(b) }; return !!m && pelasCostas(p.tokenPorId.get(id)?.direcao, m.a.x - m.b.x, m.a.y - m.b.y); };
  const encarar = (id: string | null | undefined) => { const c = emAcao && id && id !== emAcao.id ? centroDe(id) : null; if (c) p.virarPara(emAcao!.id, c); };
  /** O que o disparo faz em volta do alvo. Só com um alvo: a Rajada dividida não tem um impacto só. */
  const rastroDe = (pedido: Omit<PedidoDaTela, "atacanteTokenId">): Rastro | null => {
    const o = pedido.alvos.length === 1 && pedido.armaInstanceId ? arsenal?.armas.flatMap((x) => (x.outro ? [x, x.outro] : [x])).find((x) => x.golpe?.armaInstanceId === pedido.armaInstanceId && (!pedido.modo || x.golpe.modo === pedido.modo)) : null, faz = o ? doTiroDe(o.itemSlug, o.golpe!.flecha ?? null) : {};
    const a = emAcao && centroDe(emAcao.id), id = pedido.alvos[0]?.tokenId, b = id ? centroDe(id) : null;
    if (!Object.keys(faz).length || !a || !b) return null;
    const lugar = !faz.fica ? null : faz.fica === CAMPO_CONGELADO ? coneDaMagia(a, b, 4, p.segmentosDoAr) : areaDaMagia({}, b, "circulo", 1, p.segmentosDoAr);
    const perto = !faz.emVolta ? [] : [...tokenPorId.keys()].filter((x) => { const c = x !== id ? centroDe(x) : null; return !!c && metrosEntre(b, c) <= faz.emVolta!.raio + 0.3 && seVe(paraMundo(b), paraMundo(c), segmentos); });
    return { lugar, perto, parede: faz.flecha === "fixacao" ? paredePerto(b, segmentos, p.objetos) : null };
  };
  /** O que as armas de quem age fazem fora do ataque: voltar à mão, acender, usar o que guardaram. */
  const jaNaCena = useMemo(() => (idEmAcao && p.sceneId ? new Set(lerConjuracoes(tela.mesa.registro, p.sceneId).flatMap((c) => (c.de.tokenId === idEmAcao && (c.magia === SORVER || c.magia === CONDUCAO) && !c.cancelada && !c.desfeita ? [c.magia] : []))) : new Set<string>()), [tela.mesa.registro, p.sceneId, idEmAcao]);
  const daArma: AcoesDoCartao["noMapa"] = !emAcao || !arsenal ? [] : (() => {
    const eu = centroDe(emAcao.id), l: AcoesDoCartao["noMapa"][number][] = [], nomeDe = (id: string) => p.tokenPorId.get(id)?.nome ?? "alvo", naMaoDele = (slug: string) => arsenal.armas.filter((o) => o.itemSlug === slug);
    const inventario = personagem?.inventario ?? [], slugDe = (id: string) => inventario.find((i) => i.id === id)?.itemSlug, pecas = eu ? vinculadas(emAcao.estado.soltos, (id) => ehRevenant(slugDe(id)), eu) : [];
    if (eu && pecas.length) {
      const semReacao = reacoesRestantes(emAcao) < 1, base = { magia: CHAMADA, pa: null, reacao: true, desligada: semReacao }, nomes = [...new Set(pecas.map((s) => s.nome))].join(" e "), ids = pecas.map((s) => s.id);
      l.push({ ...base, chave: "chamar", nome: pecas.length > 1 ? `Chamar as ${pecas.length} armas` : "Chamar a arma", sub: nomes, usar: () => { fechar(); p.comandar({ t: "chamar", id: emAcao.id, pecas: ids }); } });
      for (const t of p.tokenPorId.values()) {
        const onde = doOutroLado(t.id) ? p.lugarDe(t.id) : null, passam = onde ? atravessam(pecas, eu, onde.centro, onde.raio) : [];
        if (!passam.length) continue;
        l.push({ ...base, chave: `chamar:${t.id}`, nome: `Chamar por dentro de ${t.nome}`, sub: passam.length > 1 ? `${passam.length} armas atingem` : `${passam[0].nome} atinge`, usar: () => {
          fechar(); encarar(t.id);
          void tela.atacar({ atacanteTokenId: emAcao.id, alvos: [{ tokenId: t.id, disparos: 1 }], armaInstanceId: passam[0].id.split("#")[0], modo: "arremesso", ajuste: 0, magista: arsenal.magista, chamada: { passam: passam.map((s) => s.id), voltam: ids.filter((id) => !passam.some((s) => s.id === id)) } }, 0.6);
        } });
      }
    }
    for (const o of naMaoDele(BRASA)) {
      const fio = acesaDe(trilha.efeitos, emAcao.id, o.opcaoId);
      l.push(fio ? { chave: `apagar:${o.opcaoId}`, magia: FIO, nome: `Apagar ${o.nome}`, pa: null, usar: () => { fechar(); p.comandar({ t: "tirarEfeito", efeitoId: fio.id }); } }
        : { chave: `acender:${o.opcaoId}`, magia: FIO, nome: "Fio Flamejante", sub: "+1d4 ígneo e Queimadura", pa: 1, usar: () => { fechar(); p.comandar({ t: "acender", id: emAcao.id, arma: { id: o.opcaoId, nome: o.nome } }); } });
    }
    for (const o of naMaoDele(VORAGEM)) {
      const v = vitalidadeDe(trilha.efeitos, emAcao.id, o.opcaoId), n = v?.esferas ?? 0;
      if (v && n) l.push({ chave: `sorver:${v.id}`, magia: SORVER, nome: "Sorver", sub: `${jaNaCena.has(SORVER) ? "Já usado nesta cena. " : ""}Recupera ${n}d4 PV`, pa: 1, usar: () => { fechar(); void conj.conjurar({ deTokenId: emAcao.id, paraTokenId: emAcao.id, magia: SORVER, escolha: n - 1, nivel: 1, quem: v.id }, 0.5); } });
    }
    for (const e of trilha.efeitos) if (e.magia === CONDUCAO && e.de === emAcao.id && e.em)
      l.push({ chave: `conducao:${e.id}`, magia: CONDUCAO, nome: "Condução Contínua", sub: `${jaNaCena.has(CONDUCAO) ? "Já usada nesta cena. " : ""}1d6 elétrico em ${nomeDe(e.em)}`, pa: 1, usar: () => { fechar(); void conj.conjurar({ deTokenId: emAcao.id, paraTokenId: e.em!, magia: CONDUCAO, escolha: 0, nivel: 1, quem: e.id }, 0.5); } });
    const impulso = impulsoDe(trilha.efeitos, emAcao.id);
    if (impulso && !impulso.feito && eu) for (const t of p.tokenPorId.values()) {
      const c = doOutroLado(t.id) && !estaForaDeAcao(corpoDe(t.id) ?? ESTADO_LIMPO) ? centroDe(t.id) : null;
      if (c && metrosEntre(eu, c) <= METROS_DO_IMPULSO + 5) l.push({ chave: `impulso:${t.id}`, magia: IMPULSO, nome: `Impulso até ${t.nome}`, sub: `Até ${METROS_DO_IMPULSO} m e +1 com a outra lâmina`, pa: null, usar: () => { fechar(); p.comandar({ t: "impulso", id: emAcao.id, contra: t.id }); levar(emAcao.id, adiante(eu, c, Math.min(METROS_DO_IMPULSO, Math.max(0, metrosEntre(eu, c) - 1))), METROS_DO_IMPULSO); } });
    }
    return l;
  })();
  /** O filamento e a carga de quem age: usar daqui não pede mira. */
  const semMirar = (magia: string, quem: string, mais: Partial<PedidoDaMagia> = {}) => { fechar(); void conj.conjurar({ deTokenId: emAcao!.id, magia, escolha: 0, nivel: 1, quem, ...mais }, 0.4); };
  const deixou: AcoesDoCartao["noMapa"] = !emAcao ? [] : efeitosNaMesa.filter((e) => e.de === emAcao.id).flatMap((e): AcoesDoCartao["noMapa"][number][] => {
    const eu = centroDe(emAcao.id), c = e.em ? centroDe(e.em) : e.lugar?.c ?? null, nome = e.em ? p.tokenPorId.get(e.em)?.nome ?? "alvo" : "o ponto";
    if (e.magia === CARGA_REMOTA && c) return [{ chave: `${e.id}:detonar`, magia: e.magia, nome: "Detonar a carga", sub: eu ? `A ${Math.round(metrosEntre(eu, c))} m` : undefined, pa: 1, usar: () => { fechar(); void conj.detonar(e.id, explosaoEm(c)); } }];
    if ((e.magia !== ARPAO && e.magia !== ARPAO_NO_PONTO) || !c || !eu) return [];
    const metros = Math.min(3, Math.max(0, Math.round(metrosEntre(eu, c)) - (e.em ? 1 : 0)));
    return [
      ...(metros > 0 ? [{ chave: `${e.id}:ancorar`, magia: ANCORAR, nome: "Ancorar-se", sub: `${metros} m até ${nome}`, pa: 1, usar: () => semMirar(ANCORAR, e.id, { lugar: { c, forma: "ponto", tam: 0 }, metros }) }] : []),
      ...(e.em ? [{ chave: `${e.id}:puxar`, magia: PUXAR, nome: `Puxar ${nome}`, sub: "Vigor contra Resistir", pa: 1, usar: () => semMirar(PUXAR, e.id, { paraTokenId: e.em }) }] : []),
      { chave: `${e.id}:soltar`, magia: e.magia, nome: "Soltar o filamento", pa: null, usar: () => { fechar(); p.comandar({ t: "tirarEfeito", efeitoId: e.id }); } },
    ];
  });
  const acoes: AcoesDoCartao | null = emAcao && {
    noMapa: [...daArma, ...deixou], daCena: trilha.efeitos,
    noCone: (id, m) => {
      const a = centroDe(emAcao.id), b = centroDe(id), l = a && b ? coneDaMagia(a, b, m, p.segmentosDoAr) : null;
      return { ids: l ? dentroDe(l).filter((x) => x !== emAcao.id) : [], pontos: l ? contorno(l).flatMap((q) => noPalco(deMetros(q)) ?? []) : [] };
    },
    ficha: personagem,
    aliados, emVoltaDe: (id) => { const c = p.lugarDe(id)?.centro; return [...p.tokenPorId.values()].flatMap((t) => { const l = t.id !== id && c ? p.lugarDe(t.id) : null; return l ? [{ id: t.id, nome: t.nome, d: metrosEntre(c!, l.centro) }] : []; }).sort((a, b) => a.d - b.d); }, temPara: { pv: recursosDele?.pv ?? 1, mana: (recursosDele?.mana ?? 0) + (recursosDele?.mana_temporaria ?? 0) },
    ocupada: tela.ocupada, trazido, onGuardar: (x) => setTrazido((t) => t && { ...t, x }), efeitos: emQuem(trilha.efeitos, emAcao.id), rodada: trilha.rodada,
    esferas: orbe?.esferas ? esferasSuspensas(orbe.id, orbe.esferas, orbe.vertente) : null,
    materia: daMateria(valeEm(trilha.efeitos, emAcao.id, ARSENAL), ...([["atributos", "corpo"], ["pericias", "luta"], ["pericias", "pontaria"]] as const).map(([onde, id]) => arsenal?.[onde].find((x) => x.id === id)?.valor ?? 0) as [number, number, number]),
    carga: cargaDe(trilha.efeitos, emAcao.id),
    chavesDe: (pericia) => chavesDoTeste(trilha.efeitos, emAcao.id, { semSinal: noBlackout, pericia, rodada: trilha.rodada, nomeDe: (id) => p.tokenPorId.get(id)?.nome ?? "outra pessoa" }),
    ricochetes: (id) => { const a = centroDe(emAcao.id), b = centroDe(id); return a && b && valeEm(trilha.efeitos, emAcao.id, RICOCHETE) ? superficies(a, b, segmentos) : null; },
    cama: (id) => {
      const a = centroDe(emAcao.id), b = centroDe(id), v = (x: PontoAxial, y: PontoAxial) => seVe(paraMundo(x), paraMundo(y), segmentos);
      const c = a && b && trilha.efeitos.find((e) => e.magia === CAMA && e.lugar && metrosEntre(e.lugar.c, b) <= 6 && v(a, e.lugar.c) && v(e.lugar.c, b))?.lugar?.c;
      return c ? pelaSuperficie(a!, b!, c) : null;
    },
    pelasCostas: deTras,
    giro: (id, por) => { const a = centroDe(emAcao.id), b = centroDe(id); return !!a && !!b && cruzaGiro([a, ...(por ? [por.ponto] : []), b], trilha.efeitos.flatMap((e) => { const c = e.magia === GIRO ? e.lugar?.c ?? centroDe(e.em ?? e.de) : null; return c ? [c] : []; })); },
    onEnvenenar: (e, armaId) => { fechar(); void envenenarAction({ campaignId, sceneId: p.sceneId!, efeitoId: e.id, armaId }).then((r) => { if (!r.ok) p.onErro(r.erro ?? "A dose não foi aplicada."); }, () => p.onErro("Falha de rede: a dose não foi aplicada.")); },
    onReagir: (e) => { fechar(); p.comandar({ t: "reagir", id: emAcao.id }); p.comandar({ t: "tirarEfeito", efeitoId: e.id }); },
    onSoltar: () => { fechar(); p.comandar({ t: "acao", id: emAcao.id, pa: 1 }); for (const slug of ["agarrado", "imobilizado"] as const) if (corpoDe(emAcao.id)?.cond[slug]) p.pelaFicha((onde) => condicaoAction({ ...onde, tokenId: emAcao.id, slug, por: false })); },
    onMuralha: (muralha, e) => { fechar(); p.comandar({ t: "tirarEfeito", efeitoId: muralha.id }); void conj.repetir(e.id, emAcao.id); },
    onConjurar: (o, x, alvoId, forca) => {
      fechar(); setArma(null);
      if (o.magia!.slug !== ESFERAS) { void conjurar(o, x, forca, { paraTokenId: alvoId }); return; }
      encarar(alvoId);
      // A primeira esfera sai junto com a conjuração.
      void conjurar(o, x, forca).then((id) => { if (id) void tela.atacar({ atacanteTokenId: emAcao.id, alvos: [{ tokenId: alvoId, disparos: 1 }], armaInstanceId: null, ajuste: 0, magista: arsenal?.magista ?? false, esferas: { efeitoId: id, gratis: true } }, forca); });
    },
    onEfeito: (e, pa, fim) => {
      fechar();
      if (pa) p.comandar({ t: "acao", id: emAcao.id, pa });
      if (fim === "tirar") p.comandar({ t: "tirarEfeito", efeitoId: e.id });
      if (fim === "feito") p.comandar({ t: "mudarEfeito", efeitoId: e.id, mudar: { feito: !e.feito, marca: null } });
      if (fim === "marcar") p.comandar({ t: "mudarEfeito", efeitoId: e.id, mudar: { usadoEm: trilha.rodada } });
    },
    onMarcador: (e) => { fechar(); setMarcando(e.id); },
    onRepetir: (e) => { fechar(); void conj.repetir(e.id, emAcao.id); },
    puxadoPor: (e) => (devePuxar(e, emAcao, centroDe(emAcao.id), e.quem ? centroDe(e.quem) : null, trilha.rodada) ? p.tokenPorId.get(e.quem!)?.nome ?? "a fonte" : null),
    onAtrair: () => { fechar(); p.comandar({ t: "atrair", id: emAcao.id }); },
    naAura: (e) => { const a = centroDe(e.de); return [...p.tokenPorId.values()].flatMap((t) => { const c = centroDe(t.id); return a && c && metrosEntre(a, c) <= 3.3 ? [{ id: t.id, nome: t.nome, protegido: !!e.gente?.includes(t.id) }] : []; }); },
    onProteger: (e, id) => { fechar(); p.comandar({ t: "mudarEfeito", efeitoId: e.id, mudar: { gente: e.gente?.includes(id) ? e.gente.filter((x) => x !== id) : [...(e.gente ?? []), id] } }); },
    arsenal, leitura,
    onUsar: usar,
    onAtacar: (pedido, forca) => { fechar(); setRecibo(null); encarar(pedido.alvos[0]?.tokenId); const rastro = rastroDe(pedido); void tela.atacar({ ...pedido, atacanteTokenId: emAcao.id, ...(rastro ? { rastro } : {}) } satisfies PedidoDaTela, forca); },
    onPreferir: p.narrador && emAcao.lado === "pn" ? (defesa) => p.comandar({ t: "preferida", id: emAcao.id, defesa }) : undefined,
    onMaquina: p.narrador ? (maquina) => p.comandar({ t: "maquina", id: emAcao.id, maquina }) : undefined,
    onRecarregar: (r, fica) => {
      if (!fica) fechar();
      return p.pelaFicha(async (onde) => { const x = await recarregarAction({ ...onde, tokenId: emAcao.id, armaId: r.id }); if (x.ok && x.recibo) setRecibo({ de: emAcao.id, recarga: x.recibo }); return x; }).then(recursos.reler);
    },
    onDesfazerRecarga: () => p.pelaFicha((onde) => desfazerRecargaAction({ ...onde, tokenId: emAcao.id, recibo: fora ? recibo?.recarga : null })).then(() => { setRecibo(null); return recursos.reler(); }),
    onSacar: (i) => {
      // O explosivo sai de onde está e é usado de uma vez, depois da mira.
      if (i.opcao && i.faz === "usar" && doArsenalNoMapa(i.opcao)) { usarMagia(i.opcao); return; }
      fechar();
      // Do Acesso Rápido, sacar já vem no custo do uso.
      const sacou = i.faz !== "usar" || i.pa > 1 ? p.pelaFicha((onde) => sacarAction({ ...onde, tokenId: emAcao.id, itemId: i.id, usar: i.faz === "usar" })) : null;
      if (i.opcao) void Promise.resolve(sacou).then(() => usarItem(i.opcao!, emAcao.id, true));
    },
    onPegar: (id) => { fechar(); p.comandar({ t: "acao", id: emAcao.id, pa: 1 }); p.comandar({ t: "mudarEstado", id: emAcao.id, mudar: { caidas: emAcao.estado.caidas.filter((x) => x !== id) } }); },
    onTentar: (pedido, forca) => { fechar(); if (ehOfensiva(pedido.acao)) encarar(pedido.paraTokenId); void prova.tentar(pedido.acao === "fingir" ? { ...pedido, rivais: quemPodeVer(emAcao.id) } : pedido, forca); },
    presoPor: (() => { const q = trilha.participantes.find((x) => x.estado.agarra === emAcao.id); return q ? { id: q.id, nome: q.nome } : null; })(),
    onComando: (c) => { fechar(); p.comandar(c); },
    onGastar: (pa) => { fechar(); p.comandar({ t: "acao", id: emAcao.id, pa }); },
    onLevantar: (fora ? emAcao.estado.cond.caido : token?.condicoes.includes("caido")) ? () => {
      fechar();
      p.comandar({ t: "acao", id: emAcao.id, pa: 1 });
      if (fora) void condicaoSemCombateAction({ campaignId, sceneId: p.sceneId!, tokenId: emAcao.id, slug: "caido", por: false }).then((r) => { if (!r.ok) p.onErro(r.erro); }, () => p.onErro("Falha de rede: a condição não mudou."));
      else p.pelaFicha((onde) => condicaoAction({ ...onde, tokenId: emAcao.id, slug: "caido", por: false }));
    } : undefined,
    estadoDe: (id) => corpoDe(id) ?? ESTADO_LIMPO,
    onSocorrer: (alvoId, slug) => {
      fechar();
      p.comandar(slug === "sangrando" ? { t: "conter", id: emAcao.id, alvo: alvoId, pa: 1 } : { t: "pedir", id: emAcao.id, alvo: alvoId, pa: 1, pedido: { id: crypto.randomUUID(), faz: "reduzir", slug } });
    },
    onEstabilizar: (o, alvoId) => { fechar(); p.pelaFicha((onde) => estabilizarAction({ ...onde, deTokenId: emAcao.id, alvoTokenId: alvoId, itemId: o.opcaoId, dim: o.estabiliza ?? "corpo" })); },
    onFechar: (direito) => onAlvo(null, direito),
  };

  // ── O que se escolheu na ficha ────────────────────────────────────
  const cumprir = (x: PedidoDaFicha) => {
    if (!acoes || !emAcao || !arsenal) return;
    setEscolhaDaFicha(x.faz === "parte" ? { pericia: x.pericia, pa: x.pa } : x.faz === "prova" ? { pericia: x.pericia } : {});
    const noCartao = (parte: ParteDoCartao) => { setParteInicial(parte); abrirNoToken(emAcao.id); };
    /** Feito na hora, sem tela: sem combate, ninguém fica agindo. */
    const pronto = () => { if (fora) p.onParar?.(); };
    const nada = (texto: string) => { onAviso(texto); pronto(); };
    if (caido) { setLista(false); setItens(null); abrirNoToken(emAcao.id); return; }
    if (x.faz === "opcao") {
      const o = [...arsenal.magias, ...arsenal.acessoRapido, ...arsenal.mochila].find((q) => q.chave === x.chave);
      if (o) {
        usar(o);
        const nivel = 1 + (o.magia?.niveis?.findIndex((n) => n.mana === x.mana) ?? -1);
        if (nivel > 0) setFeitico((f) => f && { ...f, x: { ...f.x, nivel } });
        return;
      }
      // Sem combate a lista não traz as que respondem a um ataque.
      const m = magiaDoCombate(x.chave.slice("magia:".length));
      if (m?.uso === "reacao") { setLista(false); nada(`${m.nome} aparece na faixa do ataque`); }
      return;
    }
    if (x.faz === "prova") {
      if (x.acao === "escapar") { noCartao("escapar"); return; }
      const alvoDela = [x.acao === "estrangular" ? emAcao.estado.agarra : null, p.marcado].find((id): id is string => !!id && p.tokenPorId.has(id) && doOutroLado(id));
      setProvaPedida(x.acao);
      if (alvoDela) abrirNoToken(alvoDela); else setComArma("");
      return;
    }
    if (x.faz === "mover") { setArmado({ forma: x.forma, caminho: null }); return; }
    if (x.faz === "parte") {
      const bolsa = arsenal.paraSacar.rapido.length + arsenal.paraSacar.mochila.length, { recargas } = arsenal;
      if (x.parte === "sacar" && !bolsa) { nada("Nada para sacar"); return; }
      if (x.parte !== "recarregar" || recargas.length > 1) { noCartao(x.parte); return; }
      if (!recargas.length) { nada("Nada para recarregar"); return; }
      void acoes.onRecarregar(recargas[0]); pronto();
      return;
    }
    if (x.faz === "recarregar") {
      const r = arsenal.recargas.find((q) => q.id === x.armaId);
      if (r) { void acoes.onRecarregar(r); pronto(); } else nada(arsenal.semRecarga[x.armaId] ?? "A arma já está cheia");
      return;
    }
    if (x.faz === "postura") { acoes.onComando({ t: "postura", id: emAcao.id, qual: emAcao.estado.postura === x.qual ? null : x.qual }); pronto(); return; }
    if (x.faz === "levantar") { if (acoes.onLevantar) { acoes.onLevantar(); pronto(); } else nada(`${emAcao.nome} não está Caído`); return; }
    acoes.onGastar(1); pronto();
  };
  const cumprirRef = useRef(cumprir), daParaCumprir = !!daEscolha && !!acoes && !!arsenal;
  cumprirRef.current = cumprir;
  useEffect(() => { if (!daParaCumprir) return; setDaEscolha(null); cumprirRef.current(daEscolha!); }, [daParaCumprir, daEscolha]);

  // O atalho já em uso, clicado de novo, cancela.
  const escolhida = armado?.magia?.chave ?? feitico?.o.chave ?? comArma ?? (alvoAberto ? arma : null), emUso = useRef<string | null>(null), aoApertar = useRef<string | null>(null);
  emUso.current = escolhida ?? itens?.chave ?? null;
  useEffect(() => {
    // Na janela, antes do cartão: apertar fora dele já o fecha, e o clique não saberia mais o que estava em uso.
    const apertou = () => { aoApertar.current = emUso.current; };
    window.addEventListener("pointerdown", apertou, true);
    return () => window.removeEventListener("pointerdown", apertou, true);
  }, []);
  const usarOuCancelar = (o: Opcao, antes: string | null, alvoId?: string) => {
    if (antes !== o.chave) { usar(o, alvoId); return; }
    largarFeitico(); largar(); setItens(null); fechar();
  };

  // 1 a 6: os atalhos da barra.
  const usarAtalho = useRef<(n: number) => boolean>(() => false);
  usarAtalho.current = (n) => {
    const o = arsenal && atalhosDaBarra(arsenal)[n - 1];
    if (!o || !emAcao) return false;
    usarOuCancelar(o, emUso.current, alvo?.tokenId && alvo.tokenId !== emAcao.id ? alvo.tokenId : undefined);
    return true;
  };
  useEffect(() => {
    if (!idEmAcao) return;
    const tecla = (e: KeyboardEvent) => {
      if (!/^[1-6]$/.test(e.key) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (document.querySelector('[aria-modal="true"]') || elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (usarAtalho.current(Number(e.key))) { e.preventDefault(); e.stopPropagation(); }
    };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [idEmAcao]);

  // As ferramentas da mesa abrem alinhadas ao botão da barra, pela esquerda.
  const mesaEl = useRef<HTMLDivElement>(null);
  const { ferramentas } = p;
  useLayoutEffect(() => {
    const raiz = mesaEl.current?.closest<HTMLElement>(".rv-mesa"), botao = mesaEl.current?.querySelector("[data-ferramentas-do-turno]");
    if (!raiz || !botao || !ferramentas) return;
    const medir = () => {
      const r = raiz.getBoundingClientRect(), b = botao.getBoundingClientRect();
      raiz.style.setProperty("--cbt-ferp-esquerda", `${b.left - r.left}px`);
      // A barra sobe nas telas estreitas: a caixa fica sempre acima dela.
      raiz.style.setProperty("--cbt-ferp-baixo", `${r.bottom - b.top + 10}px`);
    };
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(raiz); olho.observe(botao.closest(".bs")!);
    return () => olho.disconnect();
  }, [ferramentas, idEmAcao]);

  const lugarEmAcao = emAcao ? p.lugarDe(emAcao.id) : null, raio = lugarEmAcao?.raio ?? 0.5;
  const folgaDe = (id: string) => {
    const l = p.lugarDe(id), a = l && p.naTela(l.centro), b = l && p.naTela({ q: l.centro.q + l.raio, r: l.centro.r });
    return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 30;
  };
  const vulto = emAcao && <span className="av" style={estiloVar({ "--k": corDoLado(emAcao.lado) })}><Retrato token={token} lado={emAcao.lado} /></span>;
  /** Pixels da janela para pixels do palco: o desenho mora dentro dele. */
  const palco = useRef<HTMLDivElement>(null);
  const noPalco = (q: PontoAxial) => {
    const t = p.naTela(q), r = palco.current?.getBoundingClientRect();
    return t && r ? { x: t.x - r.left, y: t.y - r.top } : null;
  };

  /** O arco das costas do alvo, e o cartão do lado oposto a quem ataca, longe o bastante para não cobrir o arco nem a seta da frente. */
  const ladoLivre = (t: TokenApresentacao) => {
    const l = p.lugarDe(t.id), q = l && noPalco(l.centro), de = lugarEmAcao && noPalco(lugarEmAcao.centro);
    if (!l || !q) return { costas: null, aEsquerda: false };
    const metro = folgaDe(t.id) / l.raio, escala = metro / (Math.sqrt(3) * TAM_NO_MAPA), raioDele = raioDoDesenho(t.tamanho, false) * metro;
    return { costas: { x: q.x, y: q.y, raio: raioDele, escala, graus: grausDaDirecao(t.direcao) }, aEsquerda: !!de && de.x > q.x + 1, folga: raioDele + 10 * escala + 8 };
  };
  const lugarNoPalco = (id: string) => { const l = p.lugarDe(id), q = l && noPalco(l.centro); return q ? { ...q, raio: folgaDe(id), id } : null; };
  const pontaNoPalco = (id: string) => { const q = lugarNoPalco(id); return q && { ...q, graus: grausDaDirecao(p.tokenPorId.get(id)?.direcao) }; };
  /** Até onde o disparo desvia, em pixels, a partir do centro de quem foi atingido. */
  const raioDoDesvio = (de: string) => { const l = p.lugarDe(de), a = l && p.naTela(l.centro), b = l && p.naTela({ q: l.centro.q + METROS_DO_DESVIO, r: l.centro.r }); return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : null; };
  /** Do mesmo lado que o alvo: os encostados nele podem dividir a Rajada; os outros, só com a arma que a reparte. */
  const vizinhosDe = (id: string) => [...p.tokenPorId.values()].flatMap((t) => {
    const l = t.id !== id && doOutroLado(t.id) && (!fora || (t.lado === "pj") === (p.tokenPorId.get(id)?.lado === "pj")) ? p.lugarDe(t.id) : null;
    return l ? [{ token: t, metros: p.metrosAte(emAcao!.id, l.centro), doAlvo: p.metrosAte(id, l.centro), colado: p.metrosAte(id, l.centro) <= 1, lugar: lugarNoPalco(t.id), costas: ladoLivre(t).costas }] : [];
  });

  const avancoDe = (o: Opcao) => (emAcao && o.magia!.slug !== EMBALO ? valeEm(trilha.efeitos, emAcao.id, o.magia!.slug) : null);
  const limiteDoAvanco = (o: Opcao) => (o.magia!.slug === ARRANQUE ? 15 + (emAcao?.desloc ?? 10) : o.magia!.slug === EMBALO ? 5 : 10);
  const planoDe = (c: CaminhoPlanejado, f: FormaDeMover, magia?: Opcao) => {
    const metros = metrosDaForma(c, f);
    if (magia) {
      const pa = avancoDe(magia) ? 1 : magia.pa ?? 1, limite = limiteDoAvanco(magia), barrado = !seVe(paraMundo(c.pontos[0]), paraMundo(c.pontos[c.pontos.length - 1]), segmentos), longe = barrado || metros > limite;
      return { nome: magia.nome, pa: livre ? 0 : pa, usos: 0, sobra: 0, corre: false, ateSobra: 0, ateAndar: Infinity, falta: !livre && pa > saldo, longe, aviso: barrado ? "Caminho bloqueado" : longe ? "Longe demais" : `Até ${limite} m` };
    }
    // Contra o impulso da Manada, 1 PA a mais.
    const manada = manadaEm(trilha.efeitos, emAcao!.id), mais = contraOImpulso(manada, c.pontos[0], c.pontos[c.pontos.length - 1], manada?.quem ? centroDe(manada.quem) : null) ? 1 : 0, avisa = mais ? { aviso: "Contra o impulso: +1 PA e dano psíquico" } : {};
    if (f === "andar") { const m = custoDeMover(emAcao!, metros), pa = m.pa + mais; return { ...m, ...avisa, pa: livre ? 0 : pa, falta: !livre && pa > saldo, longe: false }; }
    const linha = opcoesDeMover(emAcao!, metros).find((x) => x.forma === f)!, o = { ...linha, pa: linha.pa + mais, ...(mais && !linha.longe ? { sub: avisa.aviso! } : {}) };
    return { nome: o.nome, pa: livre ? 0 : o.pa, usos: 1, sobra: 0, corre: f === "correr", ateSobra: 0, ateAndar: f === "correr" ? 0 : Infinity,
      falta: !livre && o.pa > saldo, longe: o.longe, aviso: o.longe ? "Longe demais" : o.sub };
  };
  const apontar = (x: number, y: number) => {
    const ponto = p.paraPonto(x, y);
    setPonteiro({ x, y });
    if (ponto && idEmAcao) setArmado((a) => a && { ...a, ...rumoDe(a, x, y, ponto) });
  };
  /** Arranque e Propulsão vão em linha reta. */
  const reto = (a: Movimento, c: CaminhoPlanejado | null): CaminhoPlanejado | null => {
    if (!a.magia || !c) return c;
    const pontos = [c.pontos[0], c.pontos[c.pontos.length - 1]], metros = Math.round(metrosEntre(pontos[0], pontos[1]));
    return { ...c, pontos, acumulado: [0, metros], metros, custo: metros };
  };
  /** O Arranque pode terminar encostado em alguém do outro lado. */
  const rumoDe = (a: Movimento, x: number, y: number, ponto: PontoAxial): Pick<Movimento, "caminho" | "contra"> => {
    const id = a.magia?.magia?.slug === ARRANQUE ? tokenEm(x, y) : null, alvo = id && doOutroLado(id) ? p.lugarDe(id) : null, eu = p.lugarDe(idEmAcao!);
    if (!alvo || !eu) return { caminho: reto(a, planejar(idEmAcao!, ponto)), contra: null };
    return { caminho: reto(a, planejar(idEmAcao!, adiante(alvo.centro, eu.centro, Math.max(1, alvo.raio + eu.raio)))), contra: id };
  };
  /** Manobrar e Esconder-se sempre pedem um teste; Saltar, só além do limite. */
  const pedeTeste = (f: FormaDeMover, metros: number): AcaoDaProva | null => (f === "manobrar" || f === "esconder" ? f : f === "saltar" && opcoesDeMover(emAcao!, metros).find((o) => o.forma === "saltar")?.sub.startsWith("Um metro") ? f : null);
  useEffect(() => { if (!alvo) setFormaNoChao(null); }, [alvo]);
  const testarMovimento = async (c: CaminhoPlanejado, acao: AcaoDaProva, escolha: { atributoId: string; periciaId: string; ajuste: number }, forca: number) => {
    const id = emAcao!.id, origem = c.pontos[0], destino = c.pontos[c.pontos.length - 1], ate = metrosDaFalha(acao, c.metros, andarDe(emAcao!));
    const rivais = acao === "esconder" ? quemPodeVer(id) : undefined;
    const saiu = await prova.tentar({ deTokenId: id, acao, ...escolha, ...(rivais ? { rivais } : {}), caminho: { origem, destino, metade: ate ? pontoEm(c.pontos, ate) : origem, metros: c.metros, ate } }, forca);
    if (saiu && acao === "esconder") daqui.current.mover(id, c, "magia");
  };
  const confirmar = (x: number, y: number) => {
    const ponto = p.paraPonto(x, y), r = ponto && idEmAcao && armado ? rumoDe(armado, x, y, ponto) : null, c = r?.caminho;
    if (!c || !armado || planoDe(c, armado.forma, armado.magia).longe) return;
    largar();
    const { magia } = armado, fim = c.pontos[c.pontos.length - 1];
    if (magia) {
      const metros = Math.round(metrosEntre(c.pontos[0], fim)), efeito = avancoDe(magia);
      void conjurar(magia, preparoInicial(magia.magia!, 1), 0, { metros, paraTokenId: r?.contra ?? null, efeitoId: efeito?.id ?? null }).then((id) => { if (id) daqui.current.mover(idEmAcao!, c, "magia"); });
      return;
    }
    if (pedeTeste(armado.forma, metrosDaForma(c, armado.forma))) {
      const onde = p.naTela(fim);
      if (onde) { setFormaNoChao(armado.forma); onAlvo({ tokenId: null, ponto: fim, tela: onde, toque: onde }); }
      return;
    }
    p.mover(idEmAcao!, c, armado.forma);
  };

  /** Uma magia de apoio em quem a conjura. */
  const emSi = alvo?.tokenId === idEmAcao && opcaoDe(arma)?.magia?.uso === "apoio";
  const alvoToken = alvo?.tokenId ? p.tokenPorId.get(alvo.tokenId) : undefined;
  /** Quem já monta o próximo ataque não precisa mais do resultado do último. */
  const preparando = comArma !== null || (!!alvo?.tokenId && doOutroLado(alvo.tokenId));
  const planoArmado = armado?.caminho && emAcao ? planoDe(armado.caminho, armado.forma, armado.magia) : null;
  useReservar(planoArmado ? emAcao?.id : undefined, planoArmado?.pa ?? 0);

  // ── Mirar e conjurar ──────────────────────────────────────────────
  const noMapa = feitico && comArma === null && !alvo ? feitico : null, eu = lugarEmAcao?.centro ?? null, magiaNoMapa = noMapa?.o.magia ?? null;
  const onde = noMapa ? ondeMirar(magiaNoMapa!, noMapa.x) : "nada", escolheGente = onde === "dois" || onde === "gente";
  const corpos = noMapa && (magiaNoMapa!.slug === BARREIRA || magiaNoMapa!.muro?.[noMapa.x.escolha]) ? [...tokenPorId.keys()].flatMap((id) => { const c = centroDe(id); return c ? [{ c }] : []; }) : [];
  const mirarEm = (centro: PontoAxial | null, rumo: PontoAxial | null) => (noMapa && eu && onde !== "nada" ? mirar(magiaNoMapa!, noMapa.x, eu, centro, rumo, noMapa.giro, corpos, segmentos, p.segmentosDoAr) : null);
  const mirada = noMapa ? mirarEm(noMapa.centro, noMapa.rumo) : null;
  /** Quem está na área que se aponta agora. */
  const naArea = noMapa && mirada?.lugar && (magiaNoMapa!.todos || magiaNoMapa!.slug === PULSO) ? [...tokenPorId.keys()].filter((id) => { const c = centroDe(id); return !!c && !(magiaNoMapa!.menosEu && id === idEmAcao) && dentroDoLugar(c, mirada.lugar!); }) : [];
  const minimoDeGente = magiaNoMapa?.minimo ?? 2, maximoDeGente = onde === "dois" ? 2 : magiaNoMapa?.ate ?? 4, alcanceDaGente = magiaNoMapa ? magiaNoMapa.alcance || magiaNoMapa.raio || 0 : 0;
  /** A mira cobre o mapa, então o hover do token vem daqui: só acende em quem o clique aceita. */
  const podeJuntar = (id: string) => { const c = centroDe(id); return !!c && !!eu && (onde === "dois" || !!magiaNoMapa!.minimo || !doOutroLado(id)) && p.metrosAte(emAcao!.id, c) <= alcanceDaGente; };
  const semCaminhoEntre = (gente: readonly string[]) => onde === "dois" && gente.length === 2 && !!eu && !seVe(paraMundo(centroDe(gente[0]) ?? eu), paraMundo(centroDe(gente[1]) ?? eu), segmentos);
  const juntar = (id: string) => {
    const c = centroDe(id), dois = onde === "dois";
    if (!c || !eu || !noMapa || (!dois && !magiaNoMapa!.minimo && doOutroLado(id))) return;
    if (p.metrosAte(emAcao!.id, c) > alcanceDaGente) { onAviso(`${tokenPorId.get(id)?.nome ?? "Alvo"} está fora do alcance`); return; }
    const { gente: antes } = noMapa, gente = antes.includes(id) ? antes.filter((x) => x !== id) : [...(antes.length >= maximoDeGente ? antes.slice(1) : antes), id];
    setFeitico({ ...noMapa, gente, pronto: gente.length >= minimoDeGente && !semCaminhoEntre(gente) });
  };
  const nomes = (ids: readonly string[]) => ids.map((id) => tokenPorId.get(id)?.nome ?? "").join(", ").replace(/, ([^,]*)$/, " e $1");
  const portaEm = (q: PontoAxial) => p.portas.map((x) => ({ x, d: metrosEntre(x.centro, q) })).filter((x) => x.d <= PERTO_DA_PORTA).sort((a, b) => a.d - b.d)[0]?.x ?? null;
  const serve = (m: ReturnType<typeof mirarEm>) => !!m && !m.fora && !m.ocupado;
  const apontarMagia = (x: number, y: number) => {
    if (escolheGente) { const id = tokenEm(x, y); setApontado(id && podeJuntar(id) ? id : null); return; }
    const q = p.paraPonto(x, y);
    // Com o cartão aberto, só outro clique muda o ponto.
    if (q) setFeitico((f) => (!f || f.pronto || onde === "aura" ? f : f.cliques ? { ...f, rumo: q } : { ...f, centro: (onde === "porta" ? portaEm(q)?.centro : null) ?? q }));
  };
  /** Um lugar que não serve não abre o cartão, nem tira o que já estava aberto. */
  const porEm = (centro: PontoAxial, mais: Partial<Feitico> = {}) => {
    if (serve(mirarEm(centro, null))) setFeitico((f) => f && { ...f, centro, rumo: null, disp: null, porta: null, pronto: true, ...mais });
    else setFeitico((f) => (!f || f.pronto ? f : { ...f, centro }));
  };
  const clicarMagia = (x: number, y: number) => {
    const q = p.paraPonto(x, y);
    if (!q || !noMapa) return;
    if (escolheGente) { const id = tokenEm(x, y); if (id) juntar(id); else if (noMapa.gente.length >= minimoDeGente && !semCaminhoEntre(noMapa.gente)) setFeitico({ ...noMapa, pronto: true }); return; }
    if (onde === "aura") { setFeitico({ ...noMapa, pronto: true }); return; }
    if (onde === "porta") {
      const porta = portaEm(q), estado = porta?.abertura.estado ?? "fechada";
      if (porta && estado === "trancada") { onAviso("A porta está trancada"); return; }
      porEm(porta?.centro ?? q, { porta: porta ? { id: porta.abertura.id, abrir: estado !== "aberta" } : null });
      return;
    }
    if (magiaNoMapa!.destino && (noMapa.cliques || noMapa.pronto)) {
      const serviu = serve(mirarEm(noMapa.centro, q));
      if (serviu || !noMapa.pronto) setFeitico({ ...noMapa, rumo: q, pronto: serviu });
      return;
    }
    const d = onde === "dispositivo" ? vistos.find((v) => pertoDe(v.c, q, 0.8)) ?? null : null;
    porEm(d?.c ?? q, { disp: d, ...(magiaNoMapa!.destino ? { pronto: false, cliques: 1 } : {}) });
  };
  const largarFeitico = useCallback(() => { setFeitico(null); setComArma(null); setApontado(null); setArma(null); setTrazido(null); }, []);
  const girar = (graus: number) => setFeitico((f) => f && { ...f, giro: (f.giro + graus) % 360 });
  /** Trocar o jeito de mirar recomeça a mira; "Em você" vai direto para o cartão. */
  const mudarPreparo = (x: Preparo) => setFeitico((f) => {
    if (!f) return f;
    const m = f.o.magia!, outra = ondeMirar(m, f.x) !== ondeMirar(m, x);
    return { ...f, x, pronto: semMira(m, x) || (f.pronto && !outra), ...(outra ? { centro: null, rumo: null, cliques: 0, disp: null, porta: null } : {}) };
  });
  /** De quem vai receber: a magia que saiu da faixa e está no cartão dessa pessoa. */
  const doAlvo = alvo?.tokenId && trazido && arma === trazido.chave ? opcaoDe(trazido.chave) : null;
  const mirarAlguem = (o: Opcao, x: Preparo) => { fechar(); setTrazido(null); setApontado(null); setFeitico(novoFeitico(o, x, { pronto: false })); setComArma(o.chave); setArma(o.chave); };
  /** Escolhida na lista do cartão, a opção não veio da mira. */
  const escolherNoCartao = (chave: string | null) => { setTrazido(null); setArma(chave); };
  const temMira = !!noMapa && (!semMira(magiaNoMapa!, noMapa.x) || noMapa.x.emVolta || magiaNoMapa!.slug === ESFERAS);
  /** O X do cartão e Esc: a mira de novo, com as escolhas guardadas. */
  const voltarAMirar = () => {
    if (doAlvo) { mirarAlguem(doAlvo, trazido!.x); return; }
    if (!noMapa || !temMira) { largarFeitico(); return; }
    if (magiaNoMapa!.slug === ESFERAS) { mirarAlguem(noMapa.o, { ...noMapa.x, noObjeto: false }); return; }
    setFeitico({ ...noMapa, pronto: false, rumo: null, cliques: 0, disp: null, porta: null });
  };
  /** Na mira de alguém, longe demais: o clique não abre o cartão. */
  const longeDe = (o: Opcao | null, x: Preparo | undefined, id: string) => { const c = centroDe(id); return !!o?.magia && !!x && !!c && !!emAcao && p.metrosAte(emAcao.id, c) > Math.max(1, noNivel(o.magia, x.nivel).alcance); };
  const apontarAlguem = (x: number, y: number) => { const id = tokenEm(x, y), chave = comArma ?? doAlvo?.chave ?? null; setApontado(id && podeReceber(chave, id) ? id : null); };
  const escolherAlguem = (x: number, y: number) => {
    const id = tokenEm(x, y), chave = comArma ?? doAlvo?.chave ?? null, preparo = feitico?.x ?? trazido?.x;
    if (!id || !podeReceber(chave, id) || longeDe(opcaoDe(chave), preparo, id)) return;
    if (feitico) setTrazido({ chave: feitico.o.chave, x: feitico.x });
    setComArma(null); setFeitico(null); setArma(chave || null); setApontado(null); abrirNoToken(id);
  };
  /** Nublar: quem não foi protegido e está à vista de quem conjura. */
  const quemVe = (gente: readonly string[]) => [...tokenPorId.keys()].filter((id) => { const c = centroDe(id); return !!c && !!eu && id !== idEmAcao && !gente.includes(id) && trilha.participantes.some((x) => x.id === id) && seVe(paraMundo(eu), paraMundo(c), segmentos); });
  const impedido = noMapa?.o.semCarga ? "sem munição" : mirada?.fora ? "fora do alcance" : mirada?.ocupado ? "espaço ocupado" : null;
  const avisoDaMira = comArma !== null ? (apontado && longeDe(feitico?.o ?? null, feitico?.x, apontado) ? "fora do alcance" : "clique em quem vai receber") : !noMapa ? ""
    : onde === "dois" ? (!noMapa.gente.length ? "clique em dois alvos" : noMapa.gente.length < 2 ? `${nomes(noMapa.gente)} e mais um` : semCaminhoEntre(noMapa.gente) ? "não há caminho livre entre os dois" : nomes(noMapa.gente))
    : onde === "gente" ? (noMapa.gente.length < minimoDeGente ? (magiaNoMapa!.varios ? `clique em até ${maximoDeGente} alvos` : magiaNoMapa!.observa ? "clique em quem fica protegido" : magiaNoMapa!.minimo ? `clique em até ${maximoDeGente} pessoas` : "clique em quem vai participar") : nomes(noMapa.gente))
    : impedido ?? (magiaNoMapa!.destino ? (noMapa.cliques ? "clique onde ele vai ser ouvido" : "clique onde o som nasce") : onde === "porta" ? "clique na porta ou no objeto" : onde === "dispositivo" ? "clique em um dispositivo" : (magiaNoMapa!.cone && magiaNoMapa!.deMim) || magiaNoMapa!.linha ? "clique para onde atirar" : magiaNoMapa!.arremesso ? "clique onde arremessar" : magiaNoMapa!.arsenal === "Instalar" ? "clique onde instalar" : "clique no mapa");
  const conjurarNoMapa = (x: Preparo, forca: number) => {
    if (!noMapa) return;
    const { o, disp, porta, gente } = noMapa;
    const m = o.magia!, c = mirada?.lugar?.c;
    largarFeitico();
    // Quem atira ou arremessa olha para onde mirou.
    if (doArsenalNoMapa(o) && noMapa.centro && m.arsenal !== "Instalar") p.virarPara(emAcao!.id, noMapa.centro);
    const cair = m.arremesso && c ? (direcao: number) => quedasDoArremesso(m, c, direcao, [...tokenPorId.keys()].flatMap((id) => { const q = centroDe(id); return q ? [{ id, c: q }] : []; }), segmentos, p.segmentosDoAr) : undefined;
    void conjurar(o, x, forca, { ...(cair ? { cair } : {}), lugar: onde === "porta" && !porta ? null : mirada?.lugar ?? null, alvo: disp?.nome ?? null, porta, ...(naArea.length ? { atingidos: naArea } : {}), ...(escolheGente ? { juntos: gente } : {}), ...(m.observa ? { atingidos: quemVe(gente) } : {}) });
  };

  // ── Reações com magia, na faixa de outra pessoa ───────────────────
  const reagem = conj.reagem.filter((q) => tela.meu({ tokenId: q.tokenId, characterId: tokenPorId.get(q.tokenId)?.characterId ?? null, nome: q.nome, pn: q.pn })
    && (trilha.participantes.find((x) => x.id === q.tokenId) ? reacoesRestantes(trilha.participantes.find((x) => x.id === q.tokenId)!) > 0 : false));
  const pertoDoToken = (a: string, b: string, ate = 10) => { const x = centroDe(a), y = centroDe(b); return a === b || (!!x && !!y && metrosEntre(x, y) <= ate + 0.5); };
  const de = (nome: string, quem: string, varios: boolean) => (varios ? `${nome} de ${quem}` : nome);
  const { troca } = tela, magicaAtual = conj.atual, faseMagica = magicaAtual ? faseDe(magicaAtual) : null;
  const trocaAberta = !!troca && troca.fase !== "fim", magicaAberta = !!magicaAtual && faseMagica !== "fim";
  /** Com um ataque e uma magia abertos, aparece primeiro o que espera por quem está olhando. */
  const trocaPede = trocaAberta && (troca!.fase === "defesa" ? p.narrador || troca!.alvos.some((a) => a.fase === "defesa" && tela.meu(a.alvo)) : quemDecide(troca!).some(tela.meu));
  const magiaPede = magicaAberta && (faseMagica === "teste" || pedeOVeredito(magicaAtual!) ? p.narrador
    : faseMagica === "freio" ? reagem.some((q) => magicaAtual!.segura!.por.includes(q.tokenId))
    : faseMagica === "resposta" ? !!magicaAtual!.para && tela.meu(magicaAtual!.para)
      : faseMagica === "saida" ? (!!magicaAtual!.para && tela.meu(magicaAtual!.para)) || (!!magicaAtual!.sobressalto && tela.meu(magicaAtual!.sobressalto.por))
        : (faseMagica === "dano" || faseMagica === "destino") && tela.meu(magicaAtual!.de));
  /** O narrador reabriu uma aba: ela passa na frente do resto. */
  const reaberta = naFrente === null ? null : trocaAberta && troca!.grupoId === naFrente ? "troca" : magicaAberta && chaveDaFaixa(magicaAtual!) === naFrente ? "magia" : null;
  const magiaNaFrente = reaberta ? reaberta === "magia" : magiaPede && !trocaPede;
  const provaAtual = prova.atual, faseProva = provaAtual ? faseDaProva(provaAtual) : null, provaAberta = !!provaAtual && faseProva !== "fim";
  const provaPede = provaAberta && provaEspera(provaAtual!, p.narrador, tela.meu);
  const mostraProva = !reaberta && !!provaAtual && (provaAberta ? (provaPede && !trocaPede && !magiaPede) || (!trocaAberta && !magicaAberta) : !trocaAberta && !magicaAberta && !preparando && provaAtual.em > Math.max(troca?.em ?? 0, magicaAtual?.em ?? 0));
  // Esquivou com folga de 7 ou mais: pode dar um passo.
  const [ficaram, setFicaram] = useState<readonly string[]>([]);
  const passo = (() => {
    const a = !mostraProva && !magicaAberta ? troca?.alvos.find((x) => esquivouComFolga(x) && tela.meu(x.alvo)) : null;
    const r = mostraProva && faseProva === "fim" && !provaAtual!.desfeita ? provaAtual!.rivais.find((x) => x.resposta === "esquivar" && x.total !== null && margemContra(provaAtual!, x) <= -7 && tela.meu(x.quem)) : null;
    const x = a ? { chave: a.workflowId, id: a.alvo.tokenId } : r ? { chave: provaAtual!.id, id: r.quem.tokenId } : null;
    return x && !ficaram.includes(x.chave) ? x : null;
  })();
  const minhaSaida = troca?.alvos.find((a) => a.sobressalto?.aberto && (tela.meu(a.alvo) || tela.meu(a.sobressalto.por))) ?? null;
  const saidaMagica = !minhaSaida && faseMagica === "saida" && magicaAtual!.para && (tela.meu(magicaAtual!.para) || tela.meu(magicaAtual!.sobressalto!.por)) ? magicaAtual : null;
  const minhaCarga = !minhaSaida && faseMagica === "destino" && tela.meu(magicaAtual!.de) ? magicaAtual : null;
  /** Quem tem Laplace valendo e alcança esta pessoa. */
  const comLaplace = (id: string) => reagem.flatMap((q) => { const e = laplaceDe(trilha.efeitos, q.tokenId); return e && pertoDoToken(q.tokenId, id, METROS_DE_LAPLACE) ? [{ q, usada: e.usadoEm === trilha.rodada }] : []; });
  /** Depois da defesa e antes do dano. */
  const segurar: ReacaoMagica[] = !troca || troca.fase !== "regiao" ? [] : reagem.flatMap((q) => troca.alvos.filter((a) => a.fase === "regiao" && a.acertou && !a.bloqueou && a.alvo.pn === q.pn).flatMap((a): ReacaoMagica[] => {
    const em = (nome: string) => a.extras.some((x) => x.nome === nome), base = { nota: "no dano", mana: 3, tokenId: q.tokenId };
    return [
      ...(q.magias.includes(ABSORVER) && a.alvo.tokenId === q.tokenId && a.tipoDano === "energetico" && !em("Absorver Energia") ? [{ ...base, chave: "absorver", magia: ABSORVER, nome: "Absorver Energia", valor: "–1d6", usar: () => void tela.segurarDano(a, q.tokenId, ABSORVER) }] : []),
      ...(q.magias.includes(ESCUDO_INSTINTIVO) && !em("Escudo Instintivo") && pertoDoToken(q.tokenId, a.alvo.tokenId, 8) ? [{ ...base, chave: `escudo:${a.workflowId}`, magia: ESCUDO_INSTINTIVO, nome: a.alvo.tokenId === q.tokenId ? "Escudo Instintivo" : `Escudo em ${a.alvo.nome}`, valor: "–5", usar: () => void tela.segurarDano(a, q.tokenId, ESCUDO_INSTINTIVO) }] : []),
    ];
  }));
  /** O que fica na mão: um d10 por pessoa e o de Sobrecarga de quem é magista. */
  const maoDoTesteDe = (x: { quem: { tokenId: string; cor: string }[]; mao?: string }) => ({ tokenId: x.mao ?? x.quem[0].tokenId, dados: x.quem.flatMap((y) => maoDoTeste(y.cor, p.escolhaDoDado.magista(y.tokenId))) });
  /** Hesitação e Pacote entram na ação de quem está do outro lado, enquanto ela não se resolve. */
  const nestaRodada = (magia: string, em: string) => lerConjuracoes(tela.mesa.registro, p.sceneId ?? "").some((c) => c.magia === magia && c.naAcao && c.rodada === trilha.rodada && !c.desfeita && !c.cancelada && c.para?.tokenId === em);
  const contraAcao = (quem: Lutador, feitas: readonly ReacaoNaAcao[], sistema: boolean, usar: (tokenId: string, magia: string, forca: number, mais?: MaisDaReacao) => void, tomavel = false): ReacaoMagica[] => {
    const maquina = corpoDe(quem.tokenId)?.maquina, semOperador = !!maquina && maquina.cd !== null;
    return [...reagem.filter((q) => q.pn !== quem.pn).flatMap((q) => [HESITACAO, ...(sistema || maquina ? [PACOTE] : []), ...(maquina && tomavel ? [USURPACAO] : [])].flatMap((slug): ReacaoMagica[] => {
      const m = magiaDoCombate(slug)!;
      if (!q.magias.includes(slug) || feitas.some((r) => r.magia === slug && r.pegou) || !pertoDoToken(q.tokenId, quem.tokenId, m.alcance)) return [];
      const pacote = slug !== HESITACAO, toma = slug === USURPACAO, cd = pacote && semOperador;
      return [{ chave: `${toma ? "usurpacao" : pacote ? "pacote" : "hesitacao"}${p.narrador ? `:${q.tokenId}` : ""}`, magia: slug, nome: de(m.nome, q.nome, p.narrador), valor: toma ? (cd && p.narrador ? `CD ${maquina!.cd}` : "") : pacote ? "+1 PA" : "–2",
        nota: pacote && nestaRodada(slug, quem.tokenId) ? "Já usado nesta rodada" : toma ? "novo alvo" : pacote ? "na ação" : "no teste", mana: m.mana, tokenId: q.tokenId,
        mao: maoDoTesteDe(testeDaReacao(slug, q.tokenId, quem.tokenId, 0, cd)), usar: (f) => usar(q.tokenId, slug, f, { semOperador: cd }) }];
    })), ...(feitas.some((r) => !r.desfeita && r.laplace?.modo === "antecipa") ? [] : comLaplace(quem.tokenId).flatMap(({ q, usada }) => trilha.participantes.filter((x) => (x.lado === "pj") !== q.pn && x.id !== quem.tokenId && (x.id === q.tokenId || (reacoesRestantes(x) > 0 && pertoDoToken(q.tokenId, x.id, METROS_DE_LAPLACE)))).map((x): ReacaoMagica => (
      { chave: `antecipa:${x.id}`, magia: LAPLACE, nome: x.id === q.tokenId ? de("Antecipação", q.nome, p.narrador) : `Antecipação em ${x.nome}`, valor: "1 PA", nota: usada ? "Já usado nesta rodada" : "age antes", mana: 0, tokenId: q.tokenId, usar: (f) => usar(q.tokenId, LAPLACE, f, { para: x.id }) }))))];
  };
  /** Segundo Desfecho: com o resultado na mesa e antes do dano, o ataque ou uma defesa do mesmo lado. */
  const desfechos: ReacaoMagica[] = !troca || troca.engasgou || troca.encerrada || !troca.alvos.every((a) => a.fase !== "defesa" && a.dano === null && !a.encerrado) ? [] : [
    ...(troca.sobrecarga?.estado === "usada" ? [] : [{ lado: "ataque" as const, golpe: undefined, quem: troca.atacante, nome: "o ataque" }]),
    ...troca.alvos.flatMap((a) => (a.defesa && a.defesa.dado !== null && a.sobrecarga?.estado !== "usada" ? [{ lado: "defesa" as const, golpe: a.workflowId, quem: a.defesa.por ?? a.alvo, nome: troca.alvos.length > 1 ? `a defesa de ${(a.defesa.por ?? a.alvo).nome}` : "a defesa" }] : [])),
  ].filter((x) => !troca.reacoes.some((r) => !r.desfeita && r.laplace?.lado === x.lado && r.laplace.golpe === x.golpe)).flatMap((x) => comLaplace(x.quem.tokenId).filter(({ q }) => q.pn === x.quem.pn).map(({ q, usada }): ReacaoMagica => (
    { chave: `desfecho:${x.golpe ?? "ataque"}`, magia: LAPLACE, nome: `Refazer ${x.nome}`, valor: "1d10", nota: usada ? "Já usado nesta rodada" : "vale um dos dois", mana: 0, tokenId: q.tokenId, mao: maoDoTesteDe({ quem: [{ tokenId: x.quem.tokenId, cor: COR_DO_REFEITO }] }),
      usar: (f) => void tela.segundo(troca, q.tokenId, { lado: x.lado, ...(x.golpe ? { golpe: x.golpe } : {}), mao: x.quem.tokenId }, f) })));
  /** Redirecionar: a Usurpação que pegou espera quem usurpou dizer o novo alvo. */
  const usurpou = (r: ReacaoNaAcao) => !!troca && r.magia === USURPACAO && !r.novo && r.pegou && troca.fase === "defesa" && podeDesfazerReacao(r);
  const mirarDeNovo = (r: ReacaoNaAcao): { id: string; nome: string }[] => (!troca || !usurpou(r) ? []
    : trilha.participantes.filter((x) => x.id !== troca.atacante.tokenId && x.id !== troca.alvos[0].alvo.tokenId && p.tokenPorId.has(x.id)).map((x) => ({ id: x.id, nome: x.nome })));
  const podeDesfazerReacao = (r: ReacaoNaAcao) => p.narrador || p.podeComandar(r.por.tokenId);
  const reacoesDaProva = provaAtual && provaAberta ? contraAcao(provaAtual.de, provaAtual.reacoes ?? [], provaAtual.acao === "pericia", (id, magia, f, mais) => void prova.reagir(provaAtual, id, magia, f, mais)) : [];
  const naTroca = troca && (troca.fase === "defesa" || troca.prende) ? contraAcao(troca.atacante, troca.reacoes, usaSistema(troca.armaUsada), (id, magia, f, mais) => void tela.reagir(troca, id, magia, f, mais), troca.fase === "defesa" && troca.alvos.length === 1 && !troca.quique) : [];
  const reacoesDaTroca: ReacaoMagica[] = !troca || troca.fase !== "defesa" ? [...segurar, ...naTroca.filter((x) => !x.chave.startsWith("antecipa")), ...desfechos] : [...naTroca, ...reagem.flatMap((q) => [
    ...(q.magias.includes(PRUMO) && troca.projetil && q.pn === troca.atacante.pn && !troca.parcelas.some((x) => x.nome === "Prumo") && pertoDoToken(q.tokenId, troca.atacante.tokenId)
      ? [{ chave: "prumo", magia: PRUMO, nome: de("Prumo", q.nome, p.narrador), valor: "+1", nota: "no ataque", mana: 2, tokenId: q.tokenId, usar: () => void tela.prumo(troca, q.tokenId) }] : []),
    ...(q.magias.includes(DEFLETIR) && troca.projetil && q.pn !== troca.atacante.pn && troca.alvos.some((a) => a.fase === "defesa" && pertoDoToken(q.tokenId, a.alvo.tokenId, 5)) && !troca.alvos.some((a) => a.defletir) ? [((): ReacaoMagica => {
      return { chave: "defletir", magia: DEFLETIR, nome: de("Defletir Projétil", q.nome, p.narrador), valor: sinal(q.cinetica), nota: "", mana: 4, mao: maoDoTesteDe({ quem: [{ tokenId: q.tokenId, cor: COR_DA_REACAO }] }), tokenId: q.tokenId, usar: (f) => void tela.defletir(troca, q.tokenId, f) };
    })()] : []),
    ...(q.magias.includes(SOBRESSALTO) ? troca.alvos.filter((a) => a.fase === "defesa" && !a.sobressalto && a.alvo.pn === q.pn && pertoDoToken(q.tokenId, a.alvo.tokenId)).map((a): ReacaoMagica => {
      return { chave: "sobressalto", magia: SOBRESSALTO, nome: a.alvo.tokenId === q.tokenId ? "Sobressalto" : `Sobressalto em ${a.alvo.nome}`, valor: sinal(q.bonus), nota: "", mana: 3, mao: maoDoTesteDe({ quem: [{ tokenId: q.tokenId, cor: COR_DA_REACAO }] }), tokenId: q.tokenId, usar: (f) => void tela.sobressalto(a, q.tokenId, f) };
    }) : []),
  ])];
  const reacoesDaMagia: ReacaoMagica[] = !magicaAtual?.para || magicaAtual.golpe ? [] : reagem.filter((q) => q.pn === magicaAtual.para!.pn && pertoDoToken(q.tokenId, magicaAtual.para!.tokenId)).flatMap((q) => [
    ...(q.magias.includes(CONTRAVETOR) && faseMagica === "freio" && magicaAtual.segura!.por.includes(q.tokenId)
      ? [{ chave: "contravetor", magia: CONTRAVETOR, nome: de("Contravetor", q.nome, p.narrador), valor: `–${Math.min(5, magicaAtual.metros ?? alcanceDoEmpurrao(magicaAtual))} m`, nota: "no recuo", mana: 2, tokenId: q.tokenId, usar: () => void conj.frear(magicaAtual, q.tokenId) }] : []),
    ...(q.magias.includes(SOBRESSALTO) && (faseMagica === "teste" || faseMagica === "resposta") && !magicaAtual.sobressalto && magicaAtual.tipo !== "repetir" ? [((): ReacaoMagica => {
      return { chave: "sobressalto", magia: SOBRESSALTO, nome: magicaAtual.para!.tokenId === q.tokenId ? "Sobressalto" : `Sobressalto em ${magicaAtual.para!.nome}`, valor: sinal(q.bonus), nota: "", mana: 3, mao: maoDoTesteDe({ quem: [{ tokenId: q.tokenId, cor: COR_DA_REACAO }] }), tokenId: q.tokenId, usar: (f) => void conj.sobressalto(magicaAtual, q.tokenId, f) };
    })()] : []),
  ]);
  const SAIR = "Clique para onde sair, até 3 m";

  // Trajetória Serpentina: acertou, e quem atacou diz no mapa para onde cada disparo segue.
  const aoAlcance = (de: string) => [...p.tokenPorId.values()].flatMap((t) => {
    const c = t.id !== de && (t.lado === "pn") !== troca!.atacante.pn && !troca!.alvos.some((a) => a.alvo.tokenId === t.id && a.acertou === false) ? centroDe(t.id) : null;
    return c && p.metrosAte(de, c) <= METROS_DO_DESVIO ? [t.id] : [];
  });
  const desvio = useDesvio(troca, aoAlcance), [desviaPor, setDesviaPor] = useState<string | null>(null);

  // Escolher um ponto: sair com o Sobressalto ou levar com a Telecinese.
  const ficar = () => setFicaram((l) => [...l, passo!.chave]), linhaDoPasso = passo && <LinhaDeReacoes texto="Clique para onde ir, até 1 m" itens={[]} ocupada={tela.ocupada} ficar={ficar} />;
  const quemSai = minhaSaida ? minhaSaida.alvo.tokenId : saidaMagica ? saidaMagica.para!.tokenId : minhaCarga ? minhaCarga.para!.tokenId : passo?.id ?? null;
  const ateOnde = minhaCarga && !minhaSaida && !saidaMagica ? alcanceDoEmpurrao(minhaCarga) : passo && !minhaSaida && !saidaMagica ? 1 : 3;
  const pedeDesvio = desvio.aberta && !quemSai, escolheDesvio = pedeDesvio && (tela.meu(troca!.atacante) || (p.narrador && desviaPor === troca!.grupoId));
  const [indo, setIndo] = useState<PontoAxial | null>(null);
  useEffect(() => setIndo(null), [quemSai]);
  /** A faixa sai de cima de onde a pessoa vai clicar. */
  const espacoDaSaida = (() => {
    if (escolheDesvio) {
      const l = [...desvio.vagas.map((v) => v.de), ...desvio.destinos].flatMap((id) => { const c = centroDe(id), q = c && p.naTela(c); return q ? [q] : []; }), xs = l.map((q) => q.x), ys = l.map((q) => q.y);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
      return { x, y, raio: Math.max(...l.map((q) => Math.hypot(q.x - x, q.y - y))) + folgaDe(desvio.vagas[0].de) };
    }
    const c = quemSai ? centroDe(quemSai) : null, q = c && p.naTela(c), perto = Math.min(3, ateOnde), b = c && p.naTela({ q: c.q + perto, r: c.r });
    return q && b ? { x: q.x, y: q.y, raio: Math.hypot(b.x - q.x, b.y - q.y) } : null;
  })();
  const chegada = (x: number, y: number) => {
    const q = p.paraPonto(x, y), c = quemSai ? centroDe(quemSai) : null, fim = q && c ? pararNaParede(c, q, ateOnde, segmentos) : null, plano = fim && quemSai ? planejar(quemSai, fim.ponto) : null;
    return fim && plano ? { ponto: plano.pontos[plano.pontos.length - 1], metros: Math.min(ateOnde, Math.round(metrosEntre(c!, plano.pontos[plano.pontos.length - 1]))) } : null;
  };
  const escolherChegada = (x: number, y: number) => {
    const fim = chegada(x, y), c = quemSai ? centroDe(quemSai) : null;
    if (!fim || !c || fim.metros < 1) return;
    const semLinha = (de: PontoAxial | null) => !!de && !seVe(paraMundo(de), paraMundo(fim.ponto), segmentos);
    if (minhaSaida && troca) {
      const at = centroDe(troca.atacante.tokenId);
      void tela.sair(minhaSaida, fim.ponto, !!at && (semLinha(at) || (troca.corpoACorpo && metrosEntre(at, fim.ponto) > Math.max(1.5, metrosEntre(at, c)))));
    } else if (saidaMagica) {
      const m = magiaDoCombate(saidaMagica.magia)!, area = trilha.efeitos.find((e) => e.id === saidaMagica.origem)?.lugar, at = centroDe(saidaMagica.de.tokenId);
      const livre = saidaMagica.tipo === "pisar" ? !!area && !dentroDoLugar(fim.ponto, area)
        : !!at && (semLinha(at) || metrosEntre(at, fim.ponto) > Math.max(m.slug === ARRANQUE ? 1.5 : noNivel(m, saidaMagica.nivel).alcance + 0.3, m.slug === ARRANQUE ? metrosEntre(at, c) : 0));
      void conj.sair(saidaMagica, fim.ponto, livre);
    } else if (minhaCarga) void conj.levar(minhaCarga, fim.ponto, fim.metros);
    else if (passo) { ficar(); levar(passo.id, fim.ponto, 1.4); }
  };
  // A mesa do narrador move quem saiu com o Sobressalto.
  const saltos = useRef(new Set<string>());
  useEffect(() => {
    if (!p.narrador) return;
    const saiu = [...[...(troca ? [troca] : []), ...tela.fechadas].flatMap((t) => t.alvos.map((a) => ({ chave: a.workflowId, id: a.alvo.tokenId, s: a.sobressalto, em: t.mudou }))),
      ...[...(magicaAtual ? [magicaAtual] : []), ...conj.fechadas].flatMap((c) => (c.para ? [{ chave: c.id, id: c.para.tokenId, s: c.sobressalto, em: c.mudou }] : []))];
    for (const q of saiu) {
      if (!q.s?.destino || saltos.current.has(q.chave)) continue;
      saltos.current.add(q.chave);
      if (Date.now() - q.em < 12_000) levar(q.id, q.s.destino, 3.4);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [troca, magicaAtual, tela.fechadas, conj.fechadas, p.narrador]);

  // ── O que as magias deixaram no mapa ──────────────────────────────
  const donoDoEfeito = (e: Efeito) => p.narrador || p.podeComandar(e.de);
  const vistos = trilha.efeitos.filter((e) => e.magia === "sinaptica_sonda" && donoDoEfeito(e)).flatMap((e) => e.dispositivos);
  const efeitoMarcado = marcado?.efeitoId ? efeitosNaMesa.find((e) => e.id === marcado.efeitoId) ?? null : null, dispMarcado = marcado?.dispositivoId ? vistos.find((d) => d.id === marcado.dispositivoId) ?? null : null;
  const pontoMarcado = efeitoMarcado?.lugar?.c ?? dispMarcado?.c ?? null, telaMarcada = pontoMarcado && p.naTela(pontoMarcado);
  const escondido = !!efeitoMarcado && conj.escondidos.some((e) => e.id === efeitoMarcado.id), desmarcar = useCallback(() => setMarcado(null), []);
  // Só o que começou depois do preparo passa na frente dele.
  const interrompe = !!feitico && (!!reaberta || (trocaAberta && troca!.em > feitico.em) || (magicaAberta && magicaAtual!.em > feitico.em) || (provaAberta && provaAtual!.em > feitico.em));
  const mostraPainel = !!feitico && !alvo && !!meuLutador && !interrompe, magiaDoPainel = feitico?.o.magia;
  const mirando = mostraPainel && !(noMapa?.pronto), comCartao = mostraPainel && !mirando;
  const semAlvo = () => { if (!feitico) return; const x = { ...feitico.x, noObjeto: true }; setComArma(null); setApontado(null); setArma(null); setFeitico(novoFeitico(feitico.o, x)); };
  const alternativa = !feitico || feitico.x.noObjeto ? undefined : magiaDoPainel!.slug === ESFERAS ? { nome: "Manter suspensas", onClick: semAlvo }
    : magiaDoPainel!.noObjeto ? { nome: magiaDoPainel!.noObjeto.nome, onClick: semAlvo } : undefined;
  /** O fim da rodada, ou um último teste na hora, toma o lugar da faixa quando nada mais espera resposta. */
  const mostraFim = !fora && !trocaAberta && !magicaAberta && !provaAberta && !mostraPainel && (!!trilha.fim || trilha.participantes.some((q) => quedasDe(q.estado).some(ultimoTeste)));
  const mostraTroca = !mostraFim && !mostraPainel && !mostraProva && !!troca && !magiaNaFrente && (trocaAberta || (!preparando && !magicaAberta && !(magicaAtual && magicaAtual.em > troca.em)));
  const mostraMagia = !mostraFim && !mostraPainel && !mostraProva && !mostraTroca && !!magicaAtual && (magicaAberta || !preparando);
  const semFaixa = !mostraFim && !mostraPainel && !mostraProva && !mostraTroca && !mostraMagia && !preparando;
  const subst = useSubstituir({ campaignId, sceneId: p.sceneId, trilha, narrador: p.narrador, tela, prova, livre: semFaixa, podeDesfazer: podeDesfazerReacao, centroDe, paraPonto: p.paraPonto, naTela: p.naTela, noPalco, folgaDe, tokenEm, planejar,
    mover: p.mover, pousar, tirarEfeito: (id) => p.comandar({ t: "tirarEfeito", efeitoId: id }), onErro: p.onErro });
  const sombra = useAssombrar({ campaignId, sceneId: p.sceneId, trilha, emAcao, narrador: p.narrador, conj, tokens: p.tokenPorId, livre: semFaixa && !ocupado && !quemSai && !marcando && !lista && !itens && !subst.feita, ocupada: tela.ocupada, meu: tela.meu,
    livreEm: (id) => { const c = centroDe(id), q = c && p.naTela(c); return q ? { ...q, raio: folgaDe(id) * 4.7 } : null; }, centroDe, paraPonto: p.paraPonto, lugarNoPalco, noPalco, segmentos, planejar, empurrar: p.empurrar, pousar, onErro: p.onErro });
  if (acoes && sombra.linhas.length) acoes.noMapa = [...acoes.noMapa, ...sombra.linhas.map((l) => ({ ...l, usar: () => { fechar(); l.usar(); } }))];
  // ── O X e as abas ─────────────────────────────────────────────────
  const limparResultados = () => { tela.limpar(); conj.limpar(); };
  const guardarTroca = () => { if (tela.comoEsta) guardar(troca!.grupoId, tela.comoEsta); else limparResultados(); }, guardarMagia = () => { if (conj.comoEsta) guardar(chaveDaFaixa(magicaAtual!), conj.comoEsta); else limparResultados(); };
  /** O narrador fecha sempre; os jogadores, só o resultado. */
  const fecharTroca = p.narrador ? guardarTroca : tela.comoEsta || minhaSaida || linhaDoPasso ? undefined : limparResultados;
  const fecharMagia = p.narrador ? guardarMagia : conj.comoEsta ? undefined : limparResultados;
  const abas: Aba[] = !p.narrador ? [] : [
    ...[...tela.fechadas].reverse().map((t): Aba => ({ chave: t.grupoId, nome: t.arma, estado: oQueFaltaNaTroca(t), pede: t.fase === "defesa" ? t.alvos.some((a) => a.fase === "defesa" && tela.meu(a.alvo)) : quemDecide(t).some(tela.meu), magia: null, danoSaiu: teveDano(t) })),
    ...[...new Set(conj.fechadas.map(chaveDaFaixa))].reverse().map((chave): Aba => {
      const cs = conj.fechadas.filter((c) => chaveDaFaixa(c) === chave), f = faseDe(cs[0]);
      return { chave, nome: magiaDoCombate(cs[0].magia)!.nome, estado: oQueFalta(cs), pede: f === "teste" || pedeOVeredito(cs[0]) || (f === "resposta" ? tela.meu(cs[0].para!) && !conj.sozinho(cs[0]) : (f === "dano" || f === "destino") && tela.meu(cs[0].de)), magia: cs[0].magia, danoSaiu: false };
    }),
  ];
  /** A que estava aberta vai para a aba no lugar da outra: nenhuma se perde. */
  const reabrir = (chave: string) => {
    if (mostraTroca && tela.comoEsta) guardar(troca!.grupoId, tela.comoEsta); else if (mostraMagia && conj.comoEsta) guardar(chaveDaFaixa(magicaAtual!), conj.comoEsta);
    setGuardadas((m) => { const n = new Map(m); n.delete(chave); return n; }); setNaFrente(chave);
  };
  const daAba = (chave: string) => ({ t: tela.fechadas.find((x) => x.grupoId === chave), c: conj.fechadas.find((x) => chaveDaFaixa(x) === chave) });
  const cancelarAba = (chave: string) => { const { t, c } = daAba(chave); if (t) void tela.cancelar(t); else if (c) void conj.cancelar(c); };
  const encerrarAba = async (chave: string) => {
    const { t, c } = daAba(chave), aba = abas.find((a) => a.chave === chave), id = t?.grupoId ?? c?.id;
    if (!aba || !id || !(await (t ? tela : conj).encerrar(id))) return;
    setEncerradas((l) => [...l.filter((x) => x.chave !== chave), { chave, id, nome: aba.nome, magia: aba.magia }]);
  };
  const reabrirEncerrada = async (chave: string) => {
    const x = encerradas.find((q) => q.chave === chave);
    if (x && (await (x.magia ? conj : tela).encerrar(x.id, true))) esquecerEncerrada(chave);
  };
  const cantoDoPalco = palco.current?.getBoundingClientRect();
  return (
    <>
      <div className="cbt cbt-mesa" data-testid={fora ? "mesa-sem-combate" : "combate-mesa"} data-abas={abas.length + encerradas.length > 0 || undefined} ref={mesaEl}>
        {!fora && <>
          <div className="smb t" /><div className="smb l" /><div className="smb r" />
          <LinhaDaRodada trilha={trilha} narrador={p.narrador} onAvancar={avancar} onVoltar={voltar} />
          <ColunasDeTurno trilha={trilha} tokenPorId={p.tokenPorId} onFocar={p.onFocar} onMenu={p.onMenuDoToken} />
        </>}
        {!fora && canto && <CartaoDeRecursos key={canto.token.id} sente={!p.narrador && canto.token.podeControlar} catalogos={catalogos} token={canto.token} dados={canto.dados} corpo={corpoDe(canto.token.id)} etiquetas={etiquetasEm(canto.token.id)} onTirarEtiqueta={(e) => { if (e.tira) p.comandar(e.tira); }}
          onSegmento={(seg, dim) => p.pelaFicha((onde) => mudarColapsoAction({ ...onde, tokenId: canto.token.id, dim, mudar: { seg } }))} onTirarFerimento={(tirar) => p.pelaFicha((onde) => ferimentoAction({ ...onde, tokenId: canto.token.id, tirar }))} efeitos={emQuem(trilha.efeitos, canto.token.id).filter(aVista)} rodada={trilha.rodada} onEncerrar={(e) => p.comandar({ t: "tirarEfeito", efeitoId: e.id })} onMudar={canto.mudar} onConsertar={consertar && podeReceber(consertar.chave, canto.token.id) ? () => consertarEm(canto.token.id) : undefined} onReparar={doOutroLado(canto.token.id) ? undefined : repararEm(canto.token.id)}
          onAbrirFicha={canto.token.characterId && canto.token.podeControlar ? () => p.onAbrirFicha(canto.token.characterId!) : undefined} onAquecerFicha={p.onAquecerFicha} />}
        {!fora && emAcao && (
          <BarraDoTurno trilha={trilha} p={emAcao} token={token} arsenal={arsenal} leitura={leitura}
            ferramentas={p.ferramentas} onComando={p.comandar} onUsar={(o) => usar(o)} onAtalho={(o, teclado) => usarOuCancelar(o, teclado ? emUso.current : aoApertar.current)} escolhida={escolhida} onMenu={p.onMenu} onFerramentas={p.onFerramentas}
            onAbrirFicha={token?.characterId && token.podeControlar ? () => p.onAbrirFicha(token.characterId!) : undefined} onAquecerFicha={p.onAquecerFicha} />
        )}
        <AbasDasFaixas abas={abas} encerradas={encerradas} ocupada={tela.ocupada} onAbrir={reabrir} onCancelar={cancelarAba} onEncerrar={(chave) => void encerrarAba(chave)} onDesfazer={(chave) => void reabrirEncerrada(chave)} onSumir={esquecerEncerrada} />
        {/* A escolha do dado toma o lugar das faixas (`FaixaDoDado`, em cima de tudo). */}
        {p.escolhaDoDado.pergunta ? null : subst.faixa ? subst.faixa : mostraFim ? (
          <FimDaRodada trilha={trilha} tokens={p.tokenPorId} narrador={p.narrador} ocupada={resolvendo || tela.ocupada} podeRolar={(id) => p.narrador || p.podeComandar(id)}
            magista={p.escolhaDoDado.magista} escolha={escolhaDoColapso} onTestar={(quem, q, f) => void testarColapso(quem, q, f)} onEscolher={(usar) => void escolherNoColapso(usar)} onResolver={() => void resolverFim()} onPassar={avancar} />
        ) : !mostraPainel && mostraProva ? (
          <FaixaDaProva key={provaAtual!.id} onErro={p.onErro} livre={espacoDaSaida} tela={prova} p={provaAtual!} trilha={trilha} narrador={p.narrador} tokens={p.tokenPorId} ocupada={tela.ocupada} sair={linhaDoPasso ?? undefined}
            magicas={reacoesDaProva.length > 0 ? <LinhaDeReacoes texto={`${provaAtual!.de.nome}: ${provaAtual!.nome}`} itens={reacoesDaProva} ocupada={tela.ocupada} /> : undefined}
            feitas={<ReacoesNaAcao feitas={provaAtual!.reacoes ?? []} ocupada={tela.ocupada} podeDesfazer={(r) => podeDesfazerReacao(r) && !provaAtual!.desfeita && (!provaAtual!.fim || !!r.faltou)} onDesfazer={(id) => void prova.desfazerReacao(provaAtual!, id)} />}
            adversarios={(x) => { const fim = x.caminho?.destino; return !fim ? [] : trilha.participantes.flatMap((q) => { const c = (q.lado === "pj") !== !x.de.pn ? centroDe(q.id) : null; return c && metrosEntre(c, fim) <= 1.6 ? [{ tokenId: q.id, characterId: tokenPorId.get(q.id)?.characterId ?? null, nome: q.nome, pn: q.lado === "pn" }] : []; }); }} />
        ) : mostraTroca && troca && escolheDesvio ? (
          <FaixaDoDesvio key={`${troca.grupoId}:desvio`} arma={troca.arma.replace(/\s*\([^()]*\)$/, "")} d={desvio} tokens={p.tokenPorId} ocupada={tela.ocupada} livre={espacoDaSaida} onDesviar={(l) => void tela.desviar(troca, l)} onFechar={p.narrador ? fecharTroca : undefined}
            quem={(id) => { const t = p.tokenPorId.get(id); return troca.alvos.find((a) => a.alvo.tokenId === id)?.alvo ?? (t ? { tokenId: id, characterId: t.characterId ?? null, nome: t.nome, pn: t.lado === "pn" } : null); }} />
        ) : mostraTroca && troca ? (
          <FaixaDaTroca key={troca.grupoId} onDesviarPor={pedeDesvio ? () => setDesviaPor(troca.grupoId) : undefined} onMudarDesvio={troca.fase === "regiao" && !teveDano(troca) && (p.narrador || !troca.alvos.some((a) => a.habilidade?.desvioDe)) && troca.alvos.some((a) => a.segue && aoAlcance(a.alvo.tokenId).length > 0) ? () => void tela.desviar(troca, null) : undefined} livre={espacoDaSaida} tela={tela} troca={troca} trilha={trilha} narrador={p.narrador} tokens={p.tokenPorId} campaignId={campaignId}
            feitas={<>{subst.naNova(troca.grupoId)}<ReacoesNaAcao feitas={troca.reacoes} ocupada={tela.ocupada} podeDesfazer={(r) => podeDesfazerReacao(r) && !teveDano(troca)} onDesfazer={(id) => void tela.desfazerReacao(troca, id)}
              alvosDe={mirarDeNovo} onAlvo={(id, alvo) => void tela.redirecionar(troca, id, alvo)} podeSubstituir={usurpou} pa={troca.pa} onSubstituir={(r) => subst.abrir(troca, r)}
              podeEscolher={(r) => !teveDano(troca) && (r.laplace?.lado === "defesa" ? troca.alvos.find((a) => a.workflowId === r.laplace!.golpe)?.sobrecarga : troca.sobrecarga)?.estado !== "usada" && (podeDesfazerReacao(r) || (!!r.laplace && p.podeComandar(r.laplace.para.tokenId)))} onEscolher={(id, vale) => void tela.escolherDesfecho(troca, id, vale)} /></>}
            magicas={minhaSaida ? <LinhaDeReacoes texto={SAIR} itens={[]} ocupada={tela.ocupada} ficar={() => void tela.sair(minhaSaida, null, false)} />
              : reacoesDaTroca.length > 0 ? <LinhaDeReacoes texto={`${troca.atacante.nome} ${troca.prende ? "acertou" : "ataca"} ${troca.alvos.length > 1 ? "vocês" : troca.alvos[0].alvo.nome}`} itens={reacoesDaTroca} ocupada={tela.ocupada} /> : linhaDoPasso ?? undefined}
            recolhida={recolhida === troca.grupoId} onRecolher={() => setRecolhida((g) => (g === troca.grupoId ? null : troca.grupoId))} onFechar={fecharTroca}
            onComecar={fora && p.narrador && p.onComecar ? () => p.onComecar!([...new Set([troca.atacante, ...troca.alvos.map((a) => a.alvo)].map((l) => l.tokenId))]) : undefined} onErro={p.onErro} />
        ) : mostraMagia && magicaAtual ? (
          <FaixaDaConjuracao key={magicaAtual.id} onComecar={fora && p.narrador && p.onComecar && ((magicaAtual.para && magicaAtual.para.tokenId !== magicaAtual.de.tokenId) || magicaAtual.atingidos?.length) ? () => p.onComecar!([...new Set([magicaAtual.de, ...(magicaAtual.para ? [magicaAtual.para] : [])].map((l) => l.tokenId).concat(magicaAtual.atingidos ?? []))]) : undefined} onFechar={fecharMagia} campaignId={campaignId} onErro={p.onErro} livre={espacoDaSaida} tela={conj} c={magicaAtual} trilha={trilha} narrador={p.narrador} tokens={p.tokenPorId} ocupada={tela.ocupada}
            magicas={saidaMagica ? <LinhaDeReacoes texto={SAIR} itens={[]} ocupada={tela.ocupada} ficar={() => void conj.sair(saidaMagica, null, false)} />
              : reacoesDaMagia.length > 0 ? <LinhaDeReacoes texto={reacoesDaMagia[0].chave === "contravetor" ? undefined : `${magicaAtual.de.nome} conjura em ${magicaAtual.para!.nome}`} itens={reacoesDaMagia} ocupada={tela.ocupada} /> : undefined} />
        ) : !mirando ? subst.feita ?? sombra.faixa : <FaixaDeMira m={magiaDoPainel!} x={feitico!.x} aviso={avisoDaMira} alternativa={alternativa} onMudar={mudarPreparo} onGirar={girar} onCancelar={largarFeitico} />}
      </div>
      {(comArma !== null || doAlvo) && emAcao && <MiraDoMovimento comCartao={!!doAlvo} onApontar={apontarAlguem} onConfirmar={escolherAlguem} onLargar={doAlvo ? voltarAMirar : largarArma} onSair={() => setApontado(null)} sobreAlvo={!!apontado} />}
      {marcando && trilha.efeitos.some((e) => e.id === marcando) && (
        <MiraDoMovimento onApontar={(x, y) => setApontado(tokenEm(x, y))} onLargar={largarMarcador} onSair={() => setApontado(null)} sobreAlvo={!!apontado}
          onConfirmar={(x, y) => {
            const id = tokenEm(x, y), c = id ? p.lugarDe(id)?.centro : p.paraPonto(x, y);
            if (!c) return;
            p.comandar({ t: "mudarEfeito", efeitoId: marcando, mudar: { feito: true, marca: { c: { q: c.q, r: c.r }, token: id, giro: id ? grausDaDirecao(p.tokenPorId.get(id)?.direcao) : 0 } } });
            largarMarcador();
          }} />
      )}
      {armado && <MiraDoMovimento onApontar={apontar} onConfirmar={confirmar} onLargar={largar} />}
      {noMapa && (mirando || (comCartao && !semMira(magiaNoMapa!, noMapa.x))) && <MiraDoMovimento comCartao={comCartao} onApontar={apontarMagia} onConfirmar={clicarMagia} onLargar={comCartao ? voltarAMirar : largarFeitico} onSair={() => setApontado(null)} sobreAlvo={escolheGente && !!apontado}
        onRoda={gira(magiaNoMapa!, noMapa.x) && onde === "area" ? (lado) => girar(lado * PASSO_DO_GIRO) : undefined} />}
      {escolheDesvio && mostraTroca && !ocupado && !marcando && <MiraDoMovimento onApontar={(x, y) => { const id = tokenEm(x, y); setApontado(id && desvio.pode(id) ? id : null); }} onSair={() => setApontado(null)} sobreAlvo={!!apontado && desvio.pode(apontado)}
        onConfirmar={(x, y) => { const id = tokenEm(x, y); if (id && desvio.pode(id)) desvio.escolher(id); }} onLargar={desvio.voltar} />}
      {subst.mira ?? sombra.mira}
      {quemSai && <MiraDoMovimento onApontar={(x, y) => setIndo(chegada(x, y)?.ponto ?? null)} onConfirmar={escolherChegada} onLargar={() => setIndo(null)} />}
      <div className="cbt cbt-frente" ref={palco}>
        <div className="cbt-sob">
          <MagiasNoMapa efeitos={efeitosNaMesa} desenhadas={desenhadas} dispositivos={vistos} donoDe={donoDoEfeito} ve={(id) => p.tokenPorId.has(id)} naTela={noPalco} lugarDe={p.lugarDe} nomesDos={fora ? [...new Set(trilha.efeitos.flatMap((e) => e.em ?? []))] : [...p.tokenPorId.keys()]} sinaisDe={sinaisDe} quedaDe={quedaDe} rodada={trilha.rodada}
          mirando={noMapa ? (onde === "dispositivo" ? "dispositivo" : "outro") : armado || comArma !== null || quemSai || marcando ? "outro" : null} mirada={mirada} todos={!!magiaNoMapa?.todos} escolhido={noMapa?.disp?.id ?? null}
          circulo={quemSai && centroDe(quemSai) ? { c: centroDe(quemSai)!, metros: ateOnde } : null}
          alcance={!mirando || !eu || (noMapa && onde === "aura") ? null : { c: eu, metros: comArma !== null || escolheGente ? noNivel(magiaDoPainel!, feitico!.x.nivel).alcance + 0.5 : limiteDaMira(magiaDoPainel!, feitico!.x) }} marcado={marcado} onMarcar={(m) => { fechar(); setMarcado(m); }}
          onDispositivo={(d) => porEm(d.c, { disp: d })} />
          {emAcao && p.podeComandar(emAcao.id) && <RastroDaMarca efeitos={trilha.efeitos} de={emAcao.id} corpos={p.corpos} naTela={noPalco} />}
          <RastroDoImpulso efeitos={trilha.efeitos} corpos={p.corpos} naTela={noPalco} />
          <ItensNoChao participantes={trilha.participantes} naTela={noPalco} podePegar={(id) => p.narrador || p.podeComandar(id)} passa={!!noMapa || !!armado || comArma !== null || !!quemSai}
            onPegar={(id, item) => { const q = trilha.participantes.find((x) => x.id === id); if (!q) return; p.comandar({ t: "acao", id, pa: 1 }); p.comandar({ t: "mudarEstado", id, mudar: { caidas: q.estado.caidas.filter((x) => x !== item) } }); }} />
        </div>
        {subst.desenho ?? sombra.desenho}{subst.cartao}
        {noMapa && comCartao && acoes && emAcao && (() => {
          // Ao lado do lugar escolhido, ou de quem foi clicado por último.
          const pessoa = escolheGente ? noMapa.gente.at(-1)! : semMira(magiaNoMapa!, noMapa.x) ? emAcao.id : null, c = pessoa ? centroDe(pessoa) : mirada?.lugar?.c, q = c && p.naTela(c);
          if (!q) return null;
          const beira = pessoa || !mirada?.lugar || mirada.lugar.forma === "ponto" ? [] : contorno(mirada.lugar).flatMap((v) => p.naTela(deMetros(v)) ?? []);
          return (
            <CartaoDaMagia key={noMapa.o.chave} ancora={q} folga={pessoa ? folgaDe(pessoa) : beira.length ? Math.max(12, Math.min(110, ...[Math.max(...beira.map((v) => Math.abs(v.x - q.x)))])) + 9 : 22}
              o={noMapa.o} x={noMapa.x} quemId={emAcao.id} voltaAMirar={temMira} seguraFora={!semMira(magiaNoMapa!, noMapa.x)} bolso={bolso} acoes={acoes} fontes={magiaNoMapa!.fonte ? [...tokenPorId.values()].filter((t) => !noMapa.gente.includes(t.id) && !!centroDe(t.id)).sort((a, b) => Number(a.id === idEmAcao) - Number(b.id === idEmAcao)).map((t) => ({ id: t.id, nome: t.nome })) : undefined}
              sub={resumoDaMira(magiaNoMapa!, noMapa.x, { mirada, ate: noMapa.rumo && eu ? metrosEntre(eu, noMapa.rumo) : null, alvos: magiaNoMapa!.todos ? naArea.length : null, nome: escolheGente ? nomes(noMapa.gente) : noMapa.porta ? (noMapa.porta.abrir ? "Abrir a porta" : "Fechar a porta") : noMapa.disp?.nome ?? null })}
              impedido={impedido && `${impedido[0].toUpperCase()}${impedido.slice(1)}`} semReacao={!livre && pagaReacao(magiaNoMapa!) && reacoesRestantes(emAcao) < 1} onMudar={mudarPreparo} onConjurar={conjurarNoMapa} onFechar={voltarAMirar} />
          );
        })()}
        {noMapa && mostraPainel && [...naArea, ...(escolheGente ? noMapa.gente : [])].map((id) => { const q = lugarNoPalco(id); return q && <span key={id} className={`cbt-alvo ${doOutroLado(id) ? "al" : "ver"}`} style={{ left: q.x - q.raio, top: q.y - q.raio, width: q.raio * 2, height: q.raio * 2 }} aria-hidden="true" />; })}
        {noMapa && mostraPainel && escolheGente && apontado && !noMapa.gente.includes(apontado) && (() => { const q = lugarNoPalco(apontado); return q && <span key={apontado} className={`cbt-alvo ap ${doOutroLado(apontado) ? "al" : "ver"}`} style={{ left: q.x - q.raio, top: q.y - q.raio, width: q.raio * 2, height: q.raio * 2 }} aria-hidden="true" />; })()}
        {marcando && apontado && (() => { const q = lugarNoPalco(apontado); return q && <span className="cbt-alvo ver" style={{ left: q.x - q.raio, top: q.y - q.raio, width: q.raio * 2, height: q.raio * 2 }} aria-hidden="true" />; })()}
        {indo && (() => { const q = noPalco(indo); return q && quemSai && <span className="cbt-alvo ver" style={{ left: q.x - folgaDe(quemSai), top: q.y - folgaDe(quemSai), width: folgaDe(quemSai) * 2, height: folgaDe(quemSai) * 2 }} aria-hidden="true" />; })()}
        {efeitoMarcado && telaMarcada && (
          <CartaoDoEfeito key={efeitoMarcado.id} ancora={telaMarcada} e={efeitoMarcado} rodada={trilha.rodada} narrador={p.narrador} meu={donoDoEfeito(efeitoMarcado)}
            perto={[...tokenPorId.values()].filter((t) => { const c = centroDe(t.id); return c && efeitoMarcado.lugar && pertoDe(c, efeitoMarcado.lugar.c, 3.2); }).map((t) => ({ id: t.id, nome: t.nome }))}
            onPd={(pd) => { p.comandar({ t: "mudarEfeito", efeitoId: efeitoMarcado.id, mudar: { pd: Math.max(0, pd) } }); if (pd < 1) desmarcar(); }}
            onAtivar={(id) => { desmarcar(); void conj.ativar(efeitoMarcado.id, id); }} onEncerrar={() => { desmarcar(); if (escondido) void conj.mudarEscondido(efeitoMarcado.id, false); else p.comandar({ t: "tirarEfeito", efeitoId: efeitoMarcado.id }); }} onFechar={desmarcar} bolso={bolso}
            onMostrar={escondido ? () => { desmarcar(); void conj.mudarEscondido(efeitoMarcado.id, true); } : undefined} onDetonar={ehInstalado(efeitoMarcado.magia) ? () => { desmarcar(); void conj.detonar(efeitoMarcado.id, explosaoEm(efeitoMarcado.lugar!.c)); } : undefined} />
        )}
        {dispMarcado && telaMarcada && (
          <CartaoDoDispositivo key={dispMarcado.id} ancora={telaMarcada} d={dispMarcado} metros={eu ? metrosEntre(eu, dispMarcado.c) : null} arsenal={arsenal} bolso={bolso}
            onUsar={(o) => usarMagia(o, undefined, dispMarcado)} onGastar={() => { desmarcar(); if (emAcao) p.comandar({ t: "acao", id: emAcao.id, pa: 1 }); }} onFechar={desmarcar} />
        )}
        {magicaAberta && magicaAtual!.para && magicaAtual!.para.tokenId !== magicaAtual!.de.tokenId && (!trocaAberta || magiaNaFrente) && <LinhasDaTroca de={lugarNoPalco(magicaAtual!.de.tokenId)} cor="#5cc8ff" ate={[lugarNoPalco(magicaAtual!.para.tokenId)]} />}
        {tela.desfazivel && (() => {
          const t = tela.desfazivel, a = t.alvos.find((x) => x.dano !== null)!, q = lugarNoPalco((a.defesa?.por ?? a.alvo).tokenId), de = lugarNoPalco(t.atacante.tokenId);
          return q && <DesfazerNoMapa key={t.grupoId} em={q} aEsquerda={!!de && de.x > q.x + 1} ocupada={tela.ocupada} onSegurar={tela.segurar} onDesfazer={() => void tela.voltar(t)} />;
        })()}
        {tela.troca && tela.troca.fase !== "fim" && <LinhasDaTroca de={lugarNoPalco(tela.troca.atacante.tokenId)} cor={corDosTracos(tela.troca.atacante.pn ? "pn" : "pj")}
          por={tela.troca.quique && noPalco(tela.troca.quique.ponto)} ate={tela.troca.alvos.map((a) => lugarNoPalco((a.defesa?.por ?? a.alvo).tokenId))} semTraco={tela.troca.alvos.map((a) => !!a.habilidade?.origens && !!a.habilidade.desvioDe)} suave={escolheDesvio || tela.troca.alvos.some((a) => a.segue?.length)} />}
        {troca && troca.fase !== "fim" && (escolheDesvio || troca.alvos.some((a) => a.segue?.length)) && <ArcosDoDesvio lugar={pontaNoPalco} metros={(a, b) => { const c = centroDe(b), d = centroDe(a); return c && d ? metrosEntre(d, c) : 1; }}
          {...(!escolheDesvio ? { vagas: vagasDecididas(troca.alvos, reparteOsDesvios(troca.armaUsada?.slug)) } : { vagas: desvio.vagas, ativo: desvio.ativo, alcanca: desvio.alcanca, apontado, nomeDe: (id) => p.tokenPorId.get(id)?.nome ?? "",
            longe: desvio.ativo === null ? [] : [...p.tokenPorId.values()].filter((t) => (t.lado === "pn") !== troca.atacante.pn && !desvio.alcanca.includes(t.id) && !desvio.vagas.some((v) => v.de === t.id || v.para === t.id)).map((t) => t.id),
            circulo: desvio.ativo === null ? null : raioDoDesvio(desvio.vagas[desvio.ativo].de) })} />}
        {fora && comArma !== null && !feitico && !apontado && emAcao && (() => {
          const l = p.lugarDe(emAcao.id), q = l && p.naTela(l.centro);
          return q && <DicaDoLugar em={q} raio={folgaDe(emAcao.id)} nome="Clique no alvo" fim="Esc cancela" />;
        })()}
        {comArma !== null && apontado && emAcao && lugarEmAcao && (() => {
          const l = p.lugarDe(apontado), o = arsenal?.armas.find((x) => x.chave === comArma), metros = l ? p.metrosAte(emAcao.id, l.centro) : 0;
          return l && <AlvoEscolhido de={noPalco(lugarEmAcao.centro)} ate={noPalco(l.centro)} raio={folgaDe(apontado)} metros={metros} eficaz={o && fimDoEficaz(noAlcance(o, metros).golpe, metros)} papel={doOutroLado(apontado) ? "al" : "ver"} cor={corDosTracos(emAcao.lado)} />;
        })()}
        {noChao && caminho && emAcao && !caido && (
          <CaminhoNoPalco caminho={caminho} forma={previa} ateAndar={previa === "andar" ? custoDeMover(emAcao, caminho.custo).ateAndar : undefined} naTela={noPalco} raio={raio} retrato={vulto} />
        )}
        {armado?.caminho && planoArmado && (
          <CaminhoNoPalco caminho={armado.caminho} forma={armado.forma} ateAndar={planoArmado.ateAndar} naTela={noPalco} raio={raio} retrato={vulto} />
        )}
        {armado?.caminho && planoArmado && ponteiro && cantoDoPalco && (
          <div className="cbt-rot" style={{ position: "absolute", left: ponteiro.x - cantoDoPalco.left + folgaDe(emAcao!.id) * 2.1, top: ponteiro.y - cantoDoPalco.top, transform: "translateY(-50%)" }}>
            <EtiquetaDeMover metros={armado.caminho.metros} custo={metrosDaForma(armado.caminho, armado.forma)} plano={{ ...planoArmado, id: emAcao!.id }} />
          </div>
        )}
        {alvo?.tokenId && emAcao && lugarEmAcao && (
          <AlvoEscolhido de={alvo.tokenId === emAcao.id ? null : noPalco(lugarEmAcao.centro)} ate={noPalco(alvo.ponto)} raio={folgaDe(alvo.tokenId)} metros={p.metrosAte(emAcao.id, alvo.ponto)} eficaz={eficaz}
            papel={alvo.tokenId === emAcao.id ? "am" : !fora && (alvoToken?.lado === "pj") === (emAcao.lado === "pj") ? "ver" : "al"} cor={corDosTracos(emAcao.lado)} />
        )}
        {alvo && emAcao && alvo.tokenId === emAcao.id && caido && (
          <CartaoDoCaido ancora={alvo.tela} folga={folgaDe(emAcao.id)} p={emAcao} bolso={bolso} acoes={fora ? null : acoes} onMover={() => { fechar(); setArmado({ forma: "andar", caminho: null }); }} onFechar={(direito) => onAlvo(null, direito)}
            onUsarMarcador={p.narrador && emAcao.estado.queda && !emAcao.estado.queda.marcador ? () => { fechar(); p.pelaFicha((onde) => mudarColapsoAction({ ...onde, tokenId: emAcao.id, mudar: { marcador: true } })); } : undefined} />
        )}
        {noPonto && !alvo && emAcao && acoes && arsenal && !caido && (
          <TesteNoPonto key={`${noPonto.id}${noPonto.faz}`} ancora={noPonto.ancora} ponto={{ id: noPonto.id, nome: noPonto.nome, faz: noPonto.faz }} p={emAcao} bolso={bolso}
            acoes={{ ...acoes, onFechar: () => setNoPonto(null), onTentar: (pedido, forca) => { setNoPonto(null); acoes.onTentar(pedido, forca); } }} />
        )}
        {lista && !alvo && emAcao && acoes && arsenal && !caido && (() => {
          const l = p.lugarDe(emAcao.id), tela = l && p.naTela(l.centro);
          return tela && <TelaDeMagias ancora={tela} folga={folgaDe(emAcao.id)} p={emAcao} magias={arsenal.magias} bolso={bolso} acoes={{ ...acoes, onFechar: () => setLista(false) }} />;
        })()}
        {(lista || itens) && !alvo && emAcao && !arsenal && (() => {
          const l = p.lugarDe(emAcao.id), tela = l && p.naTela(l.centro);
          return tela && <TelaCarregando ancora={tela} folga={folgaDe(emAcao.id)} titulo={itens ? "Usar item" : "Magias"} onFechar={() => { setLista(false); setItens(null); }} />;
        })()}
        {itens && !alvo && emAcao && acoes && arsenal && !caido && (() => {
          const l = p.lugarDe(emAcao.id), tela = l && p.naTela(l.centro);
          const perto = [...p.tokenPorId.values()].flatMap((t) => { const x = t.id === emAcao.id || (t.characterId && (t.lado === "pj") === (emAcao.lado === "pj")) ? p.lugarDe(t.id) : null; return x ? [{ id: t.id, nome: t.nome, metros: p.metrosAte(emAcao.id, x.centro) }] : []; }).sort((a, b) => Number(b.id === emAcao.id) - Number(a.id === emAcao.id) || a.metros - b.metros);
          return tela && <TelaDeItens key={itens.chave ?? ""} ancora={tela} folga={folgaDe(emAcao.id)} p={emAcao} arsenal={arsenal} bolso={bolso} acoes={{ ...acoes, onFechar: () => setItens(null) }} inicial={itens.chave} para={itens.para} perto={perto} onUsar={usarItem} />;
        })()}
        {alvo && emAcao && acoes && noChao && !caido && (
          <CartaoDoChao key={`${alvo.tela.x},${alvo.tela.y}`} ancora={alvo.tela} p={emAcao} metros={caminho?.custo ?? p.metrosAte(emAcao.id, alvo.ponto)} semTerreno={caminho?.metros ?? p.metrosAte(emAcao.id, alvo.ponto)} bolso={bolso}
            semCaminho={!caminho} acoes={acoes} onPrever={setPrevia} inicial={formaNoChao} pedeTeste={(f) => pedeTeste(f, caminho ? metrosDaForma(caminho, f) : 0)}
            onTestar={(_f, acao, escolha, forca) => { fechar(); if (caminho) void testarMovimento(caminho, acao, escolha, forca); }}
            onMover={(o) => { fechar(); if (caminho) p.mover(emAcao.id, caminho, o.forma); }} />
        )}
        {alvo && emAcao && acoes && alvo.tokenId === emAcao.id && !emSi && !caido && (
          <CartaoDoPersonagem key={`${alvo.tokenId}${parteInicial ?? ""}`} ancora={alvo.tela} folga={folgaDe(alvo.tokenId)} p={emAcao} bolso={bolso} acoes={acoes} inicial={parteInicial} escolha={escolhaDaFicha}
            onArmar={(forma) => { fechar(); setArmado({ forma, caminho: null }); }} />
        )}
        {alvo && emAcao && acoes && alvoToken && !caido && (alvo.tokenId !== emAcao.id || emSi) && (() => {
          const comum = { ancora: alvo.tela, folga: folgaDe(alvoToken.id), alvoId: alvoToken.id, nome: alvoToken.nome, metros: p.metrosAte(emAcao.id, alvo.ponto), bolso, acoes: doAlvo ? { ...acoes, onFechar: voltarAMirar } : acoes };
          // Conjurando pelo anel, voltar é voltar para a lista de magias.
          const escolher = (chave: string | null) => { escolherNoCartao(chave); if (conjurando && chave === null) { fechar(); setLista(true); } };
          const magia = opcaoDe(arma)?.magia, ajuda = fora ? !!magia && (alvoToken.id === emAcao.id || serveAoAliado(magia)) && (alvoToken.lado === "pj") === (emAcao.lado === "pj") : (alvoToken.lado === "pj") === (emAcao.lado === "pj");
          return ajuda ? <CartaoDoAliado key={alvoToken.id} {...comum} quem={emAcao} corpo={corpoDe(alvoToken.id)} inicial={arma} onEscolher={escolher} pv={alvoToken.pv !== null && alvoToken.pvMax ? { atual: alvoToken.pv, max: alvoToken.pvMax } : null} /> : <CartaoDoAlvo key={alvoToken.id} {...comum} {...ladoLivre(alvoToken)} token={alvoToken} quem={emAcao} vizinhos={vizinhosDe(alvoToken.id)} inicial={arma} acaoInicial={provaPedida} periciaInicial={escolhaDaFicha.pericia} onEscolher={escolher} onVerRetrato={p.verRetrato(alvoToken.id)} onEficaz={setEficaz} />;
        })()}
        <AnimacoesDeCombate registro={tela.mesa.registro} sceneId={p.sceneId} pintor={p.ataques} palco={palco} corpos={p.corpos} objetos={p.objetos} paredes={segmentos} efeitos={efeitosNaMesa} aoDesenhar={setDesenhadas}
          dispositivos={p.narrador ? p.dispositivos : vistos} doJogador={(id) => p.tokenPorId.get(id)?.lado === "pj"} />
      </div>
    </>
  );
}

/** Ao lado de quem apanhou, no lado livre do golpe, enquanto ainda dá para voltar atrás. */
function DesfazerNoMapa({ em, aEsquerda, ocupada, onSegurar, onDesfazer }: { em: { x: number; y: number; raio: number }; aEsquerda: boolean; ocupada: boolean; onSegurar: (sim: boolean) => void; onDesfazer: () => void }) {
  useEffect(() => () => onSegurar(false), [onSegurar]);
  return (
    <button type="button" className={`botao botao--neutro botao--m botao--sobre cbt-volta${aEsquerda ? " e" : ""}`} style={{ left: em.x + (aEsquerda ? -1 : 1) * (em.raio + 12), top: em.y }} disabled={ocupada} data-testid="troca-desfazer"
      onPointerEnter={() => onSegurar(true)} onPointerLeave={() => onSegurar(false)} onClick={onDesfazer}><Undo2 size={14} strokeWidth={2} />Desfazer</button>
  );
}

/** O token escolhido acende, e uma linha o liga a quem age. Longe, ela diz a distância; além do alcance eficaz, segue em laranja, como no Mover. */
function AlvoEscolhido({ de, ate, raio, metros, eficaz = null, papel, cor }: { de: { x: number; y: number } | null; ate: { x: number; y: number } | null; raio: number; metros: number; /** Onde a cor troca, em metros; `null` = a linha inteira está no alcance eficaz. */ eficaz?: number | null; papel: "am" | "al" | "ver"; cor: string }) {
  if (!ate) return null;
  const n = de ? Math.hypot(ate.x - de.x, ate.y - de.y) : 0, r = raio * 1.5, u = de && n > 2.2 * r ? { x: (ate.x - de.x) / n, y: (ate.y - de.y) / n } : null;
  const a = de && u && { x: de.x + u.x * r, y: de.y + u.y * r }, b = u && { x: ate.x - u.x * r, y: ate.y - u.y * r };
  // A troca fica entre as duas pontas do traço, mesmo quando cairia debaixo de um token.
  const corte = eficaz === null ? null : Math.min(n - r, Math.max(r, (n * eficaz) / Math.max(1, metros))), troca = de && u && corte !== null ? { x: de.x + u.x * corte, y: de.y + u.y * corte } : null;
  // Com duas cores, o número fica no trecho maior, longe do ponto da troca.
  const [p, q] = !troca || corte === null ? [de, ate] : corte >= n / 2 ? [a, troca] : [troca, b];
  return (
    <>
      <span className={`cbt-alvo ${papel}`} style={{ left: ate.x - raio, top: ate.y - raio, width: raio * 2, height: raio * 2 }} aria-hidden="true" />
      {a && b && (
        <>
          <svg className="cbt-caminho" aria-hidden="true">
            <path d={`M${a.x} ${a.y}L${(troca ?? b).x} ${(troca ?? b).y}`} fill="none" stroke={cor} strokeWidth={1.8} strokeLinecap="round" strokeOpacity={0.7} strokeDasharray="2 7" />
            {troca && <path d={`M${troca.x} ${troca.y}L${b.x} ${b.y}`} fill="none" stroke={LARANJA} strokeWidth={2.4} strokeLinecap="round" strokeDasharray="11 6" data-testid="combate-alem-do-eficaz" />}
            {troca && <circle cx={troca.x} cy={troca.y} r={5} fill={LARANJA} stroke="#02070b" strokeWidth={2} />}
          </svg>
          {n >= 4.4 * r && p && q && <span className="met" style={{ left: (p.x + q.x) / 2, top: (p.y + q.y) / 2 }}>{metros} m</span>}
        </>
      )}
    </>
  );
}

interface NoPalco { id: string; x: number; y: number; raio: number }
/** Do atacante a cada alvo, enquanto a troca não acaba. */
function LinhasDaTroca({ de, ate, por, cor, semTraco, suave }: { /** A estes o tiro chegou por outro caminho. */ semTraco?: readonly boolean[]; /** Mais apagado, atrás dos arcos do desvio. */ suave?: boolean; /** Onde o projétil rebate. */ por?: { x: number; y: number } | null; de: NoPalco | null; ate: (NoPalco | null)[]; cor: string }) {
  const anel = (q: NoPalco, papel: "am" | "al", chave: string | number) => (
    <span key={chave} data-corpo-de={q.id} className={`cbt-alvo ${papel}`} style={{ left: q.x - q.raio, top: q.y - q.raio, width: q.raio * 2, height: q.raio * 2 }} aria-hidden="true" />
  );
  return (
    <div className="cbt-sob">
      {de && (
        <svg className="cbt-caminho cbt-linha" aria-hidden="true">
          {ate.map((q, i) => {
            if (q && por) {
              const la = Math.hypot(por.x - de.x, por.y - de.y) || 1, lb = Math.hypot(por.x - q.x, por.y - q.y) || 1, ra = Math.min(la, de.raio * 1.5), rb = Math.min(lb, q.raio * 1.5);
              return <path key={i} d={`M${de.x + ((por.x - de.x) / la) * ra} ${de.y + ((por.y - de.y) / la) * ra}L${por.x} ${por.y}L${q.x + ((por.x - q.x) / lb) * rb} ${q.y + ((por.y - q.y) / lb) * rb}`} fill="none" stroke={cor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={0.95} />;
            }
            const n = q ? Math.hypot(q.x - de.x, q.y - de.y) : 0, r = (q?.raio ?? 0) * 1.5;
            if (!q || semTraco?.[i] || n <= 2.2 * r) return null;
            const u = { x: (q.x - de.x) / n, y: (q.y - de.y) / n };
            return <path key={i} d={`M${de.x + u.x * r} ${de.y + u.y * r}L${q.x - u.x * r} ${q.y - u.y * r}`} fill="none" stroke={cor} strokeWidth={1.8} strokeLinecap="round" strokeOpacity={suave ? 0.6 : 0.95} />;
          })}
        </svg>
      )}
      {de && anel(de, "am", "de")}
      {ate.map((q, i) => q && anel(q, "al", i))}
    </div>
  );
}
