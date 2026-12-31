"use client";

/** O menu do botão direito: abre ao lado do que foi clicado e diz o que dá para fazer ali. */

import { maoDoTeste } from "./dadoDeSobrecarga";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowBigRightDash, ChevronRight, ArrowLeftRight, ArrowUpFromDot, ArrowUpFromLine, Dices, Droplet, EyeOff, Flame, Footprints, Hand,
  CircleUserRound, RefreshCcw, ShieldHalf, Spline, Timer, Undo2, Unlink, type LucideIcon,
  BrickWall, Magnet, Sparkles, Target,
} from "lucide-react";
import { Cabecalho, Caixa, type CorDoSub, Linha, LinhaDeAcao } from "./Cartao";
import { formatarMetros } from "../dominio/paredes";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { ehMagista, type Arsenal, type AtributoId, type Golpe, type NaBolsa, type Objeto, type Opcao, type Recarga, atalhosDaBarra, doArsenalNoMapa, extraDaFlecha, fimDoEficaz, magiasNoCartao, opcoesContra, noAlcance, noModo, opcoesDeApoio, opcoesEmSi, testeDaArma } from "./arsenal";
import { PUXAR, dadosDoUso } from "./arsenalNoMapa";
import { type Efeito, duracaoDe } from "./efeitos";
import { EscolhasDaMagia } from "./EscolhasDaMagia";
import { JanelaDaDescricao, type Leitura } from "./JanelaDaDescricao";
import { descricaoDe } from "./descricao";
import { maoDaMagia } from "./FaixaDaMagia";
import { IconeDaAcao, IconeDaMagia, IconeDaMunicao, IconeDaOpcao } from "./icones";
import { LinhaDaOpcao, danoDaOpcao } from "./LinhaDaOpcao";
import { ListaDePericias } from "./ListaDePericias";
import { type Chave, PECONHA, daMagia, doLaplace, RAJADAS, danoDaRajada, ehDeArremesso, ehProjetilFisico, extrasDoAtaque, extrasDoRevestimento, parcelasDasChaves, penalidadeDoGiro, textoDoExtra } from "./noAtaque";
import type { Superficie } from "./quique";
import { desfazerRecarga } from "./recarga";
import { Passo, sinal } from "./FaixaDaTroca";
import { COMANDO, EMBALO, ENLACE, ESFERAS, MANADA, NUBLAR, cdDe, magiaDoCombate, noNivel, pagaReacao, semTestar, testaTecnomagia } from "./magias";
import { Segmentos } from "./Colapso";
import { type EstadoDoCorpo, type Maquina, ajustesDoGolpe, ajustesDoTeste, estaForaDeAcao, nomeDaQueda, quedasDe } from "./estado";
import { BotaoDeRolar } from "./mao";
import type { Character } from "@/lib/character";
import { semArmaBase } from "@/lib/character/itemDisplayName";
import { useDicaPortal } from "../painel/ui/DicaPortal";
import { type Preparo, preparoInicial } from "./mira";
import { d4DosSurtos, maoDosSurtos, surtosDoPreparo } from "./SurtosDaMagia";
import { impactoNaMagia } from "./surtos";
import { DEFESAS_PREFERIDAS, type ComandoCombate, type DefesaPreferida, type FormaDeMover, type OpcaoDeMover, type Participante, opcoesDeMover } from "./modelo";
import { Custo, Retrato, corDoLado, estiloVar } from "./pecas";
import { type DadoExtra, ajustesDoAtaque, daCriatura, emComum, nomeDoDano, repartir } from "./troca";
import { type AcaoDaProva, MANOBRAS, NOME_NO_PONTO, PA_DE_ARROMBAR, PROVAS, type PontoDaProva, ehManobra, ehOfensiva, paDeEscapar } from "./prova";
import { type Ajuste, AjustesDaRolagem, BotaoDeAjustar, Chaves, Conta, Interruptor, PontoCegoDoAlvo, PontoCegoNoAjuste, PontoCegoPelasCostas, SEM_AJUSTE, Teste, ajusteComPericia, ajusteInicial, cegoContra, comPericia, comPontoCego, conta, trocarCegoContra } from "./Teste";
import { ArcoDasCostas, type LugarDasCostas } from "./ArcoDasCostas";
import { METROS_DA_VARREDURA, ajustesDaArma, danoDaArea, jaGastouAutonomia } from "./familias";
import { ConeNoPalco, HabilidadesDaArma, naHabilidade } from "./HabilidadesDaArma";
import type { PedidoDaAcao } from "./useProva";
import type { PedidoDaTela } from "./useTroca";

const ICONE: Record<FormaDeMover, LucideIcon> = { andar: Footprints, correr: ArrowBigRightDash, manobrar: Spline, saltar: ArrowUpFromDot, esconder: EyeOff, magia: Sparkles };
export const NOME_DA_FORMA: Record<FormaDeMover, string> = { andar: "Andar", correr: "Correr", manobrar: "Manobrar", saltar: "Saltar", esconder: "Esconder-se", magia: "Magia" };

export interface AcoesDoCartao {
  /** De quem age. */ ficha?: Character | null;
  arsenal: Arsenal | null;
  /** Para abrir a descrição com o botão direito. */ leitura: Leitura | null;
  /** Arma, magia ou item; com alvo, já marca o alvo. */
  onUsar: (o: Opcao, alvoId?: string) => void;
  onAtacar: (p: Omit<PedidoDaTela, "atacanteTokenId">, forca: number) => void;
  /** Só o narrador, nos PN. */
  onPreferir?: (d: DefesaPreferida) => void;
  /** Só o narrador: quem age é uma máquina, e quem responde pelo sistema dela. */ onMaquina?: (m: Maquina | null) => void;
  /** Postura e turno preparado: fecha o cartão e manda. */ onComando: (c: ComandoCombate) => void;
  /** Gasta PA em algo que a mesa resolve falando. */
  onGastar: (pa: number) => void;
  /** `fica`: o cartão continua aberto. Termina com a munição nova na tela. */ onRecarregar: (r: Recarga, fica?: boolean) => Promise<void>;
  onDesfazerRecarga: () => Promise<void>;
  onSacar: (i: NaBolsa) => void;
  /** Interagir: a arma volta do chão para a mão. */ onPegar: (itemId: string) => void;
  /** Mirar, Fintar, as manobras e o que mais pede um teste. */ onTentar: (p: PedidoDaAcao, forca: number) => void;
  /** Quem segura quem age. */ presoPor: { id: string; nome: string } | null;
  /** Magia escolhida para esta pessoa, já com as escolhas. */ onConjurar: (o: Opcao, x: Preparo, alvoId: string, forca: number) => void;
  /** Quem está por perto e do mesmo lado, começando por quem age. */ aliados: readonly { id: string; nome: string }[]; /** Todos à vista, dos mais perto desta pessoa aos mais longe. */ emVoltaDe: (id: string) => readonly { id: string; nome: string }[]; /** O que há para ceder. */ temPara: { pv: number; mana: number };
  ocupada: boolean; /** A magia que veio da faixa de mira, com as escolhas dela: guardadas para voltar a mirar. */ trazido: { chave: string; x: Preparo } | null; onGuardar: (x: Preparo) => void;
  /** Magias que valem em quem age. */ efeitos: readonly Efeito[]; rodada: number;
  /** Paga `pa` e usa o efeito: `tirar` encerra, `marcar` conta como usado na rodada. */
  onEfeito: (e: Efeito, pa: number, fim: "tirar" | "marcar" | "feito" | null) => void;
  onRepetir: (e: Efeito) => void;
  /** Manada: o nome da fonte, se o primeiro PA ainda é para chegar perto dela. */ puxadoPor: (e: Efeito) => string | null; onAtrair: () => void;
  /** Nublar: quem está na aura, e quem dela está protegido. */ naAura: (e: Efeito) => readonly { id: string; nome: string; protegido: boolean }[]; onProteger: (e: Efeito, id: string) => void;
  /** Carga para detonar, filamento preso: o que quem age pode fazer com o que deixou no mapa. */ noMapa: readonly { chave: string; magia: string; nome: string; sub?: string; pa: number | null; /** Gasta 1 Reação em vez de PA. */ reacao?: boolean; desligada?: boolean; usar: () => void }[];
  /** Tudo o que vale na cena, para as habilidades da arma. */ daCena: readonly Efeito[];
  /** Quem um cone na direção desta pessoa pega, e o desenho dele no palco. */ noCone: (alvoId: string, metros: number) => { ids: string[]; pontos: { x: number; y: number }[] };
  /** Enlace: escolher no mapa onde o marcador fica. */ onMarcador: (e: Efeito) => void;
  /** As Esferas suspensas, como mais uma opção de ataque. */ esferas: Opcao | null;
  /** O que o Arsenal pôs na mão. */ materia: readonly Opcao[];
  /** A energia absorvida, enquanto dura. */ carga: { subtipo: string | null } | null;
  /** Assistente, Enlace…: o que pode valer num teste desta Perícia. */ chavesDe: (periciaId: string | null) => Chave[];
  /** Ricochete valendo: onde o projétil pode bater até chegar nesta pessoa. `null` = não está valendo. */ ricochetes: (alvoId: string) => Superficie[] | null;
  /** Cama Elástica a até 6 m desta pessoa. */ cama: (alvoId: string) => Superficie | null;
  /** Quem age está às costas desta pessoa. */ pelasCostas: (alvoId: string) => boolean;
  /** O caminho cruza uma Barreira Giratória. */ giro: (alvoId: string, por: Superficie | null) => boolean;
  onEnvenenar: (e: Efeito, armaId: string) => void; onReagir: (e: Efeito) => void; onSoltar: () => void; /** Repete o teste contra `e` e gasta a Muralha. */ onMuralha: (muralha: Efeito, e: Efeito) => void;
  onLevantar?: () => void;
  estadoDe: (tokenId: string) => EstadoDoCorpo;
  /** Interagir para conter o sangramento ou apagar as chamas, em si ou em quem está ao lado. */ onSocorrer: (alvoId: string, slug: "sangrando" | "queimando") => void;
  /** Kit de Estabilização em quem caiu. */ onEstabilizar: (o: Opcao, alvoId: string) => void;
  /** `direito`: foi o botão direito, fora do cartão, que o fechou. */ onFechar: (direito?: boolean) => void;
}

/** O botão direito numa opção do cartão abre a descrição dela ao lado; de novo na mesma, fecha. */
function useLerNoCartao({ arsenal, leitura }: AcoesDoCartao) {
  const [lida, setLida] = useState<Opcao | null>(null);
  /** As Esferas suspensas, a arma do Arsenal e o Ataque Secundário contam o que está escrito na opção de origem. */
  const origem = (o: Opcao): Opcao => (o.icone.magia && arsenal?.magias.find((x) => x.opcaoId === o.icone.magia))
    || (o.chave.startsWith(SEGUNDA) ? { ...o, chave: o.chave.slice(SEGUNDA.length) } : o);
  return {
    lida, fechar: () => setLida(null), lendo: (o: Opcao) => !!lida && lida.chave === origem(o).chave,
    abrir: (o: Opcao) => () => { const x = origem(o); if (leitura && descricaoDe(x, leitura.catalogos)) setLida((l) => (l?.chave === x.chave ? null : x)); },
    janela: lida && leitura && arsenal ? <JanelaDaDescricao o={lida} atalhos={atalhosDaBarra(arsenal)} leitura={leitura} aoLado onFechar={() => setLida(null)} /> : null,
  };
}
type LerNoCartao = ReturnType<typeof useLerNoCartao>;

export function Moldura({ ancora, folga, livrar, tipo = "", titulo, sub, corDoSub, junto, abaixo, aEsquerda, refazer = "", alturaDeAntes, ler, voltaAMirar, fim, lista, escVolta, onFora, onVoltar, onFechar, children }: {
  /** Antes do ✕. */ fim?: ReactNode; /** Ocupa o cartão no lugar do conteúdo, que espera a volta. */ lista?: ReactNode; /** Esc volta um passo em vez de fechar. */ escVolta?: boolean;
  ler?: LerNoCartao; /** Fechar devolve a magia à faixa de mira. */ voltaAMirar?: boolean; /** Um clique fora do cartão; sem isto, ele fecha. */ onFora?: (direito: boolean) => void;
  /** Altura do cartão de onde este veio: fica no mesmo lugar, e o que não couber rola. */ alturaDeAntes?: number;
  /** Quanto mais longe abrir, de cada lado, para não cobrir quem está ali. */ livrar?: { d: number; e: number };
  /** Prefere abrir à esquerda; sem espaço de um lado, vai para o outro. */ aEsquerda?: boolean;
  /** Muda quando o cartão muda de altura: ele se ajeita de novo. */ refazer?: string;
   onVoltar?: () => void; ancora: { x: number; y: number }; folga: number; /** `vc`, `of` e `apo` põem a faixa de cor no topo; sem eles, não há faixa. */ tipo?: string; titulo: string; sub?: string; corDoSub?: CorDoSub; abaixo?: boolean;
  /** O que abriu este cartão, em `data-junto-do-cartao`: clicar ali não conta como clicar fora. */ junto?: string; onFechar: (direito?: boolean) => void; children: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState<{ left: number; top: number; lado: "b" | "d" | "e"; seta: number; alto?: number } | null>(null);
  useLayoutEffect(() => {
    const caixa = el.current, palco = caixa?.offsetParent?.getBoundingClientRect();
    if (!caixa || !palco) return;
    const w = caixa.offsetWidth, h = caixa.offsetHeight, m = 12, piso = palco.height - 90; // a barra do turno fica livre
    const x = ancora.x - palco.left, y = ancora.y - palco.top;
    const prender = (v: number, max: number) => Math.max(m, Math.min(max, v));
    const alto = (top: number) => (alturaDeAntes === undefined ? undefined : piso - top);
    if (abaixo && y + folga + 9 + (alturaDeAntes ?? h) <= piso) {
      const left = prender(x - w / 2, palco.width - w - m), top = y + folga + 9;
      setLugar({ lado: "b", left, top, seta: x - left - 8, alto: alto(top) });
      return;
    }
    const fd = Math.max(folga, livrar?.d ?? 0), fe = Math.max(folga, livrar?.e ?? 0);
    const cabeD = x + fd + 9 + w <= palco.width - m, cabeE = x - fe - 9 - w >= m, lado = cabeD && !(aEsquerda && cabeE) ? "d" : "e";
    const top = prender(y - Math.min(70, h / 2), piso - h);
    setLugar({ lado, left: lado === "d" ? Math.min(x + fd + 9, Math.max(x + folga + 9, palco.width - m - w)) : Math.max(m, x - fe - 9 - w), top, seta: prender(y - top - 8, h - 28), alto: alto(top) });
  }, [ancora.x, ancora.y, folga, livrar?.d, livrar?.e, abaixo, aEsquerda, refazer, alturaDeAntes]);

  // Campo que já abre pronto para escrever: só recebe o foco depois que o cartão tem lugar e aparece.
  const visivel = lugar !== null;
  useEffect(() => { if (visivel) el.current?.querySelector<HTMLElement>("[data-foco]")?.focus({ preventScroll: true }); }, [visivel]);

  const fechar = useRef(onFechar), deFora = useRef(onFora ?? onFechar);
  fechar.current = escVolta && onVoltar ? onVoltar : onFechar; deFora.current = onFora ?? onFechar;
  const deQuem = useRef(junto);
  deQuem.current = junto;
  const lerAgora = useRef(ler);
  lerAgora.current = ler;
  useEffect(() => () => lerAgora.current?.fechar(), []);
  useEffect(() => {
    const caixa = el.current;
    // `preventScroll`: o menu já está posicionado dentro da tela.
    caixa?.querySelector<HTMLElement>(".atk, button.lg:not([disabled]), .tile:not([disabled])")?.focus({ preventScroll: true });
    const fora = (e: PointerEvent) => {
      const dono = (e.target as Element).closest?.("[data-junto-do-cartao]")?.getAttribute("data-junto-do-cartao");
      if (!caixa?.contains(e.target as Node) && dono !== "" && (!dono || dono !== deQuem.current)) deFora.current(e.button === 2);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (lerAgora.current?.lida) lerAgora.current.fechar(); else fechar.current(); return; }
      const passo = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
      if (!passo || !caixa?.contains(document.activeElement)) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && document.activeElement?.matches("input[type=text]")) return;
      e.preventDefault(); e.stopPropagation();
      const itens = [...caixa.querySelectorAll<HTMLElement>(".atk, button.lg:not([disabled]), .tile:not([disabled])")];
      itens[(itens.indexOf(document.activeElement as HTMLElement) + passo + itens.length) % itens.length]?.focus();
    };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", tecla, true);
    return () => { document.removeEventListener("pointerdown", fora, true); document.removeEventListener("keydown", tecla, true); };
  }, []);

  // Abrir a lista ou voltar dela troca o que está na tela: o teclado continua dali.
  const comLista = !!lista, antes = useRef(comLista);
  useEffect(() => {
    if (antes.current === comLista) return;
    antes.current = comLista;
    const achar = (s: string) => el.current?.querySelector<HTMLElement>(s);
    (comLista ? achar('.per[aria-pressed="true"]') ?? achar(".per") : achar(".ajp") ?? achar("button.atk"))?.focus({ preventScroll: true });
  }, [comLista]);

  const seta = lugar?.lado === "b" ? { left: lugar.seta } : { top: lugar?.seta };
  return (
    <Caixa ref={el} className={`${lugar?.lado ?? "d"} ${tipo}`} role="dialog" aria-label={titulo} data-testid="combate-cartao"
      style={lugar ? { left: lugar.left, top: lugar.top, maxHeight: lugar.alto } : { visibility: "hidden" }} onContextMenu={(e) => e.preventDefault()}>
      <span className="st" style={seta} /><span className="st i" style={seta} />
      <Cabecalho titulo={titulo} sub={sub} corDoSub={corDoSub} fim={fim} onVoltar={onVoltar} rotuloDoFechar={voltaAMirar ? "Voltar a mirar" : "Fechar"} onFechar={() => onFechar()} />
      {lista || children}
      {ler?.janela}
    </Caixa>
  );
}

const lucide = (Icone: LucideIcon) => <Icone size={18} strokeWidth={1.7} aria-hidden="true" />;

/** O que cada cartão sabe sobre o PA de quem age. Na trégua ninguém gasta. */
export interface Bolso { saldo: number; livre: boolean; /** Sem combate: o custo em PA nem aparece. */ fora?: boolean }
export { conta };

function Levantar({ bolso, acoes }: { bolso: Bolso; acoes: AcoesDoCartao }) {
  return acoes.onLevantar ? <Linha icone={lucide(ArrowUpFromLine)} nome="Levantar" sub="Você está Caído" {...conta(bolso, 1)} tipo="ja" onClick={acoes.onLevantar} /> : null;
}

const SOCORRO = { sangrando: { nome: "Conter o sangramento", rotulo: "Sangrando", Icone: Droplet }, queimando: { nome: "Apagar as chamas", rotulo: "Queimando", Icone: Flame } } as const;
/** Interagir contra o que machuca no fim da rodada. */
function Socorro({ alvoId, bolso, acoes }: { alvoId: string; bolso: Bolso; acoes: AcoesDoCartao }) {
  const e = acoes.estadoDe(alvoId);
  return (["sangrando", "queimando"] as const).filter((s) => e.cond[s] && !(s === "sangrando" && e.contido === acoes.rodada)).map((s) => (
    <Linha key={s} icone={lucide(SOCORRO[s].Icone)} nome={SOCORRO[s].nome} sub={`${SOCORRO[s].rotulo} ${e.cond[s]}`} {...conta(bolso, 1)} onClick={() => acoes.onSocorrer(alvoId, s)} />
  ));
}

export function CartaoDoChao({ ancora, p, metros, semTerreno, bolso, semCaminho, acoes, onPrever, onMover, pedeTeste, inicial, onTestar }: {
  ancora: { x: number; y: number }; p: Participante; metros: number; /** Sem o custo do terreno difícil. */ semTerreno: number; bolso: Bolso; semCaminho: boolean; acoes: AcoesDoCartao;
  onPrever: (f: FormaDeMover) => void; onMover: (o: OpcaoDeMover) => void;
  /** Este movimento pede um teste antes. */ pedeTeste: (f: FormaDeMover) => AcaoDaProva | null; /** Veio do movimento armado, já no ponto. */ inicial: FormaDeMover | null; onTestar: (f: FormaDeMover, acao: AcaoDaProva, escolha: { atributoId: string; periciaId: string; ajuste: number; chaves?: string[] }, forca: number) => void;
}) {
  const ler = useLerNoCartao(acoes), [forma, setForma] = useState(inicial), [aj, setAj] = useState<Ajuste>(SEM_AJUSTE), acao = forma && pedeTeste(forma), o = acao && !semCaminho ? opcoesDeMover(p, metros, semTerreno).find((x) => x.forma === forma && !x.longe) : null;
  if (acao && o) return (
    <Moldura key="teste" ancora={ancora} folga={26} tipo="apo lx" titulo="Mover" sub={formatarMetros(acao === "manobrar" || acao === "saltar" ? semTerreno : metros)} refazer={`${aj.aberto}${aj.lista}`} onVoltar={() => { setForma(null); setAj(SEM_AJUSTE); }} onFechar={acoes.onFechar} {...trocandoPericia({ acao, arsenal: acoes.arsenal, aj, onAjuste: setAj })}>
      <AcaoEscolhida acao={acao} sub={o.sub} pa={o.pa} bolso={bolso} />
      <Teste acao={acao} quem={p} alvoId={null} pa={o.pa} aj={aj} onAjuste={setAj} bolso={bolso} acoes={acoes} onRolar={(e, f) => onTestar(o.forma, acao, e, f)} />
    </Moldura>
  );
  return (
    <Moldura ancora={ancora} folga={26} tipo="vc" titulo="Mover" sub={semCaminho ? "Sem caminho livre" : formatarMetros(metros)} ler={ler} onFechar={acoes.onFechar}>
      <div className="ls">
        <Levantar bolso={bolso} acoes={acoes} />
        {opcoesDeMover(p, metros, semTerreno).map((o) => (
          <Linha key={o.forma} icone={lucide(ICONE[o.forma])} nome={o.nome} sub={(!semCaminho && o.motivo) || o.sub} {...conta(bolso, o.pa)}
            desligada={semCaminho || o.longe} onPassar={() => onPrever(o.forma)} onClick={() => (pedeTeste(o.forma) ? setForma(o.forma) : onMover(o))} />
        ))}
        {acoes.arsenal?.magias.filter((m) => m.magia ? m.magia.uso === "movimento" : m.pessoal && m.tipo === "Movimento").map((o) => (
          <Linha key={o.chave} icone={<IconeDaOpcao o={o} tam={18} traco={1.7} />} nome={o.nome} {...conta(bolso, o.pa)} mana={avancoAtivo(acoes, o) ? null : o.mana} sub={avancoAtivo(acoes, o)} tipo={ler.lendo(o) ? "lndo" : ""} onLer={ler.abrir(o)} onClick={() => acoes.onUsar(o)} />
        ))}
        <Linha icone={lucide(Hand)} nome="Interagir" sub="Com algo que está aqui" {...conta(bolso, 1)} tipo="sp" onClick={() => acoes.onGastar(1)} />
      </div>
    </Moldura>
  );
}

function Ladrilho({ icone, nome, custo, ativo, tipo = "", onLer, onClick }: { onLer?: () => void; icone: ReactNode; nome: string; custo?: ReactNode; /** Liga e desliga: a Postura em uso. */ ativo?: boolean; tipo?: string; onClick: () => void }) {
  return <button type="button" className={`u tile${tipo && ` ${tipo}`}`} aria-pressed={ativo} onContextMenu={onLer} onClick={onClick}>{icone}<span className="nq">{nome}</span>{custo}</button>;
}
const pequeno = (Icone: LucideIcon) => <Icone size={19} strokeWidth={1.6} aria-hidden="true" />;

/** Arranque ou Propulsão já valendo: avançar de novo custa só 1 PA. */
const avancoAtivo = (acoes: AcoesDoCartao, o: Opcao): string | null => {
  const e = o.magia?.slug === EMBALO ? undefined : acoes.efeitos.find((x) => x.magia === o.magia?.slug);
  return !e ? null : e.usadoEm === acoes.rodada ? "Já usado nesta rodada" : duracaoDe(e, acoes.rodada);
};

/** O que a pessoa pode fazer com uma magia que vale nela. */
function LinhasDosEfeitos({ bolso, acoes }: { bolso: Bolso; acoes: AcoesDoCartao }) {
  const linhas = acoes.efeitos.flatMap((e) => {
    const m = magiaDoCombate(e.magia), icone = <IconeDaMagia magia={e.magia} tam={18} traco={1.7} />, l: ReactNode[] = [];
    const por = (chave: string, nome: string, sub: string, pa: number, f: () => void) => l.push(<Linha key={`${e.id}:${chave}`} icone={icone} nome={nome} sub={sub} {...(pa ? conta(bolso, pa) : { pa: null })} onClick={f} />);
    if (e.magia === "cinetica_mao_invisivel") por("usar", "Usar a Mão Invisível", "Em um objeto a até 8 m", 1, () => acoes.onEfeito(e, 1, null));
    if (e.magia === "material_miniatura") por("voltar", "Voltar ao tamanho normal", "A miniatura precisa estar a até 5 m", 1, () => acoes.onEfeito(e, 1, "tirar"));
    if (e.magia === "cognitiva_tunel_atencional") por("romper", "Romper o túnel", "Túnel Atencional", 1, () => acoes.onEfeito(e, 1, "tirar"));
    if (e.magia === "cognitiva_modular_emocao" && e.escolha === 0) {
      const pagou = e.usadoEm === acoes.rodada;
      por("contra", "Agiu contra a emoção", pagou ? "Já pagou nesta rodada" : "A ação custa +1 PA", pagou ? 0 : 1, () => (pagou ? acoes.onFechar() : acoes.onEfeito(e, 1, "marcar")));
    }
    if (e.magia === PECONHA && !e.arma && (e.pd ?? 0) > 0) for (const a of acoes.arsenal?.armas ?? []) {
      if (!acoes.efeitos.some((x) => x.magia === PECONHA && x.arma?.id === a.opcaoId)) por(`dose:${a.opcaoId}`, `Envenenar ${a.nome}`, `${e.pd} ${e.pd === 1 ? "dose" : "doses"}`, 1, () => acoes.onEnvenenar(e, a.opcaoId));
    }
    if (e.magia === "material_memoria_de_forma") por("forma", "Refazer a forma", "1 Reação. Recupera até 10 PD", 0, () => acoes.onReagir(e));
    if (e.magia === "sinaptica_replay") por("replay", "Repetir o comando", "No mesmo sistema, a até 20 m", 2, () => acoes.onEfeito(e, 2, "tirar"));
    if (e.magia === ENLACE) por("marcar", e.feito ? "Tirar o marcador" : "Pôr um marcador", e.feito ? "Os outros ganham +1 com ele" : "Clique no mapa no que você está vendo", 0, () => (e.feito ? acoes.onEfeito(e, 0, "feito") : acoes.onMarcador(e)));
    if (e.magia === "energetica_leitura_arcana") por("analisar", "Analisar um vestígio", "Vertente, nível, origem e assinatura", 1, () => acoes.onEfeito(e, 1, null));
    if (e.magia === "cognitiva_muralha_mental") for (const x of acoes.efeitos) {
      const c = magiaDoCombate(x.magia);
      if (c?.vertente === "cognitiva" && c.teste && x.de !== x.em && x !== e) por(`muralha:${x.id}`, `Repetir ${c.teste}`, `Contra ${c.nome}. A Muralha se desfaz`, 0, () => acoes.onMuralha(e, x));
    }
    if (e.magia === "biotica_musculo_elastico" && e.em && (["agarrado", "imobilizado"] as const).some((s) => acoes.estadoDe(e.em!).cond[s])) por("soltar", "Escorregar para fora", "Livra de Agarrado ou Imobilizado", 1, acoes.onSoltar);
    const fonte = e.magia === MANADA ? acoes.puxadoPor(e) : null;
    if (fonte) por("atrair", `Aproximar-se de ${fonte}`, "O primeiro PA da rodada vai para isso", 1, acoes.onAtrair);
    if (e.magia === NUBLAR && e.em === e.de) for (const x of acoes.naAura(e)) por(`aura:${x.id}`, x.protegido ? `Deixar de proteger ${x.nome}` : `Proteger ${x.nome}`, "Nublar", 0, () => acoes.onProteger(e, x.id));
    if (e.magia === COMANDO) por("cumpriu", "Ordem cumprida", "O Comando termina", 0, () => acoes.onEfeito(e, 0, "tirar"));
    if (m?.repete) por("repetir", `Repetir ${m.repete === "Vigor" ? "Vigor" : m.teste}`, `Contra ${m.nome}`, 0, () => acoes.onRepetir(e));
    return l;
  });
  linhas.push(...acoes.noMapa.map((x) => <Linha key={x.chave} icone={<IconeDaMagia magia={x.magia} tam={18} traco={1.7} />} nome={x.nome} sub={x.sub} {...(x.pa ? conta(bolso, x.pa) : { pa: null })} reacao={x.reacao} desligada={x.desligada} onClick={x.usar} />));
  return linhas.length ? <div className="ls" style={{ marginBottom: 0 }}>{linhas}</div> : null;
}

/** A ação menor escolhida, sozinha na lista, com o teste embaixo. */
function AcaoEscolhida({ acao, nome = PROVAS[acao].nome, sub, pa = PROVAS[acao].pa, bolso }: { acao: AcaoDaProva; nome?: string; sub?: string; pa?: number; bolso: Bolso }) {
  return (
    <div className="ats"><LinhaDeAcao on icone={<IconeDaAcao acao={acao} tam={21} />} nome={nome} sub={sub && <small>{sub}</small>} custo={!bolso.fora && <Custo {...conta(bolso, pa)} />} /></div>
  );
}

type NaMoldura = Partial<Pick<Parameters<typeof Moldura>[0], "titulo" | "sub" | "fim" | "lista" | "escVolta" | "onVoltar">>;
interface EscolhaDaPericia { arsenal: Arsenal | null; aj: Ajuste; onAjuste: (a: Ajuste) => void }
/** Usar Perícia: primeiro a lista, depois o teste, com o topo de quem o cartão mostra, igual ao ataque. Voltar do teste reabre a lista. */
function usarPericia({ nome = PROVAS.pericia.nome, sub, pa, arsenal, aj, onAjuste, bolso, sair }: EscolhaDaPericia & { nome?: string; sub?: string; pa: number; bolso: Bolso; sair?: () => void }): NaMoldura {
  const lista = aj.lista && arsenal;
  return {
    onVoltar: lista ? sair : () => onAjuste({ ...aj, lista: true }),
    ...(lista ? { titulo: nome, sub, fim: <Custo {...conta(bolso, pa)} />, lista: <ListaDePericias arsenal={arsenal} atual={aj.pericia} onEscolher={(x) => onAjuste(comPericia(aj, x))} /> } : {}),
  };
}
/** Numa ação que já tem perícia, a lista é uma janela à parte, de onde se volta. */
export function trocandoPericia({ acao, nome, daAcao, vertente, arsenal, aj, onAjuste }: EscolhaDaPericia & { acao?: AcaoDaProva; nome?: string; daAcao?: { pericia: string | null; atributo: AtributoId }; vertente?: number }): NaMoldura {
  if (!aj.lista || !arsenal) return {};
  const padrao = daAcao ?? (acao ? { pericia: PROVAS[acao].pericia, atributo: PROVAS[acao].atributo } : null);
  return {
    titulo: "Trocar perícia", sub: nome ?? (acao && PROVAS[acao].nome), escVolta: true, onVoltar: () => onAjuste({ ...aj, lista: false }),
    lista: <ListaDePericias arsenal={arsenal} atual={aj.pericia ?? padrao?.pericia} padrao={padrao} vertente={vertente} onEscolher={(x) => onAjuste(comPericia(aj, x, padrao?.pericia, vertente !== undefined))} />,
  };
}

/** Investigar ou Arrombar num Ponto de Interesse: a Perícia se escolhe aqui e o narrador libera na faixa. */
export function TesteNoPonto({ ancora, ponto, p, bolso, acoes }: { ancora: { x: number; y: number }; ponto: PontoDaProva; p: Participante; bolso: Bolso; acoes: AcoesDoCartao }) {
  const [aj, setAj] = useState<Ajuste>(() => ajusteInicial("pericia")), pa = ponto.faz === "arrombar" ? PA_DE_ARROMBAR : PROVAS.pericia.pa;
  return (
    <Moldura ancora={ancora} folga={26} tipo="apo lx" titulo={ponto.nome} sub={NOME_NO_PONTO[ponto.faz]} refazer={`${aj.aberto}${aj.lista}`} onFechar={acoes.onFechar} {...usarPericia({ nome: NOME_NO_PONTO[ponto.faz], sub: ponto.nome, pa, arsenal: acoes.arsenal, aj, onAjuste: setAj, bolso })}>
      <Teste acao="pericia" nome={NOME_NO_PONTO[ponto.faz]} quem={p} alvoId={null} pa={pa} aj={aj} onAjuste={setAj} bolso={bolso} acoes={acoes}
        onRolar={(escolha, forca) => acoes.onTentar({ deTokenId: p.id, acao: "pericia", paraTokenId: null, ...escolha, ponto }, forca)} />
    </Moldura>
  );
}

const FAZ = { troca: "Troca com o que está na mão", mao: "Fica na mão", usar: "Sacar e usar em você" } as const;
function LinhaDaBolsa({ icone, nome, sub, pa, bolso, onClick, testid }: { icone: Opcao["icone"]; nome: string; sub: string; pa: number; bolso: Bolso; onClick: () => void; testid: string }) {
  return (
    <div className="atw"><button type="button" className="u atk" onClick={onClick} data-testid={testid}>
      <span className="ibx"><IconeDaOpcao o={{ icone }} tam={21} tamArma={22} traco={1.6} /></span><span className="nm"><b>{nome}</b><small>{sub}</small></span><span className="pav"><Custo {...conta(bolso, pa)} /></span>
    </button></div>
  );
}

/** Quantos PA ficam guardados. A ação e o gatilho se dizem à mesa. */
function PrepararTurno({ ancora, folga, p, bolso, acoes, guardar = 2, onVoltar }: { ancora: { x: number; y: number }; folga: number; p: Participante; bolso: Bolso; acoes: AcoesDoCartao; guardar?: number; onVoltar: () => void }) {
  const max = Math.max(1, bolso.saldo), [pa, setPa] = useState(Math.min(guardar, max));
  return (
    <Moldura ancora={ancora} folga={folga} abaixo tipo="vc" titulo={p.nome} sub="Preparar turno" onVoltar={onVoltar} onFechar={acoes.onFechar}>
      <span className="mh sgh">PA guardados</span>
      <div className="seg" role="group" aria-label="PA guardados">
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => <button key={n} type="button" className="u" aria-pressed={n === pa} onClick={() => setPa(n)} data-testid={`combate-guardar-${n}`}>{n} PA</button>)}
      </div>
      <p className="ntc">Diga à mesa a ação e o gatilho. Quando ele acontecer, você gasta 1 Reação e age.</p>
      <div className="pf"><span className="pfb"><button type="button" className="botao botao--solid" disabled={bolso.saldo < 1} onClick={() => acoes.onComando({ t: "preparar", id: p.id, pa })} data-testid="combate-preparar">Preparar<Custo {...conta(bolso, pa)} /></button></span></div>
    </Moldura>
  );
}

/** As magias de quem age, com as linhas da lista dos três pontos. Sem PA que chegue, o custo fica vermelho e a magia continua valendo. */
export function TelaDeMagias({ ancora, folga, p, magias, alturaDeAntes, bolso, acoes, onVoltar }: { ancora: { x: number; y: number }; folga: number; p: Participante; magias: readonly Opcao[]; alturaDeAntes?: number; bolso: Bolso; acoes: AcoesDoCartao; /** Aberta direto pelo anel, não há para onde voltar. */ onVoltar?: () => void }) {
  const ler = useLerNoCartao(acoes);
  return (
    <Moldura ancora={ancora} folga={folga} abaixo tipo="pgm" titulo="Magias" alturaDeAntes={alturaDeAntes} ler={ler} onVoltar={onVoltar} onFechar={acoes.onFechar}>
      <div className="ats">
        {!magias.length && <span className="mh">Nenhuma magia aprendida</span>}
        {magias.map((o) => {
          // As que o combate ainda não conduz abrem pela ficha.
          const m = o.magia;
          if (!m) return <LinhaDaOpcao key={o.chave} o={o} lendo={ler.lendo(o)} custo={{ ...conta(bolso, o.pa), mana: o.mana }} onContextMenu={ler.abrir(o)} onClick={() => acoes.onUsar(o)} />;
          const avanco = m.uso === "movimento" && m.slug !== EMBALO && acoes.efeitos.some((e) => e.magia === m.slug);
          return <LinhaDaOpcao key={o.chave} o={o} lendo={ler.lendo(o)} custo={{ ...conta(bolso, pagaReacao(m) ? null : avanco ? 1 : o.pa), mana: avanco ? null : o.mana }}
            onContextMenu={ler.abrir(o)} onClick={() => acoes.onUsar(o, m.uso === "apoio" && onVoltar ? p.id : undefined)} />;
        })}
      </div>
    </Moldura>
  );
}

/** Enquanto a ficha de quem age não chega. */
export const TelaCarregando = ({ ancora, folga, titulo, onFechar }: { ancora: { x: number; y: number }; folga: number; titulo: string; onFechar: () => void }) => (
  <Moldura key="carregando" ancora={ancora} folga={folga} abaixo tipo="pgm" titulo={titulo} onFechar={onFechar}><div className="ats" role="status"><span className="mh">Carregando…</span></div></Moldura>
);
/** Quem pode receber um item daqui. */
export interface Recebedor { id: string; nome: string; metros: number }
/** Os itens que se usam e, escolhido um, em quem. */
export function TelaDeItens({ ancora, folga, p, arsenal, bolso, acoes, inicial, para, perto, onUsar }: {
  ancora: { x: number; y: number }; folga: number; p: Participante; arsenal: Arsenal; bolso: Bolso; acoes: AcoesDoCartao;
  /** Já escolhido em outro lugar. */ inicial: string | null; para: string | null; perto: readonly Recebedor[]; onUsar: (o: Opcao, alvoId: string) => void;
}) {
  const ler = useLerNoCartao(acoes), [chave, setChave] = useState(inicial), [quem, setQuem] = useState(para);
  const o = [...arsenal.acessoRapido, ...arsenal.mochila].find((x) => x.chave === chave), recebem = o?.apoio ? perto.filter((x) => x.id === p.id || o.cabeA(x.metros)) : [];
  const escolhido = recebem.find((x) => x.id === quem) ?? recebem.find((x) => x.id === p.id) ?? null;
  const linha = (x: Opcao) => <LinhaDaOpcao key={x.chave} o={x} lendo={ler.lendo(x)} custo={{ ...conta(bolso, x.pa), mana: null }} onContextMenu={ler.abrir(x)} onClick={() => { ler.fechar(); setChave(x.chave); }} />;
  if (o) return (
    <Moldura key="item" ancora={ancora} folga={folga} abaixo tipo="apo" ler={ler} titulo="Usar item" refazer={o.chave} onVoltar={inicial ? undefined : () => { ler.fechar(); setChave(null); }} onFechar={acoes.onFechar}>
      <div className="ats"><div className="atw on"><span className="u atk" onContextMenu={ler.abrir(o)}>
        <span className="ibx"><IconeDaOpcao o={o} tam={21} traco={1.6} /></span><span className="nm"><b>{o.nome}</b><small>{[o.efeito ?? o.alcance, o.tipo].filter(Boolean).join(" · ")}</small></span></span></div></div>
      {recebem.length > 1 && (
        <>
          <span className="mh sgh">Em quem</span>
          <div className="seg" role="group" aria-label="Em quem">
            {recebem.map((x) => <button key={x.id} type="button" className="u" aria-pressed={escolhido?.id === x.id} onClick={() => setQuem(x.id)} data-testid={`item-em-${x.id}`}>{x.nome}</button>)}
          </div>
        </>
      )}
      <div className="pf"><span className="pfb"><button type="button" className="botao botao--solid" disabled={acoes.ocupada} onClick={() => onUsar(o, escolhido?.id ?? p.id)} data-testid="item-usar">Usar<Custo {...conta(bolso, o.pa)} /></button></span></div>
    </Moldura>
  );
  return (
    <Moldura key="itens" ancora={ancora} folga={folga} abaixo tipo="pgm" titulo="Usar item" ler={ler} onFechar={acoes.onFechar}>
      <div className={arsenal.acessoRapido.length + arsenal.mochila.length > 7 ? "ats rol" : "ats"}>
        {!arsenal.acessoRapido.length && !arsenal.mochila.length && <span className="mh">Nenhum item para usar</span>}
        {arsenal.acessoRapido.length > 0 && <span className="mh">Acesso Rápido</span>}{arsenal.acessoRapido.map(linha)}
        {arsenal.mochila.length > 0 && <span className="mh">Mochila</span>}{arsenal.mochila.map(linha)}
      </div>
    </Moldura>
  );
}

/** O que a janela da ficha já perguntou: a perícia do teste e os PA a guardar. */
export interface EscolhaDaFicha { pericia?: string; pa?: number }
/** As telas que o cartão de quem age abre por dentro. */
export type ParteDoCartao = "preparar" | "sacar" | "recarregar" | "escapar" | "pericia" | "magias";
export function CartaoDoPersonagem({ ancora, folga, p, bolso, acoes, inicial, escolha, onArmar }: {
  /** Já escolhida na ficha. */ inicial?: ParteDoCartao | null; escolha?: EscolhaDaFicha;
  ancora: { x: number; y: number }; folga: number; p: Participante; bolso: Bolso; acoes: AcoesDoCartao; onArmar: (f: FormaDeMover) => void;
}) {
  const ler = useLerNoCartao(acoes), um = () => acoes.onGastar(1), { arsenal, presoPor } = acoes, magias = acoes.arsenal ? magiasNoCartao(acoes.arsenal) : [];
  const [parte, setParte] = useState<ParteDoCartao | null>(inicial ?? null), [alturaDoMenu, setAlturaDoMenu] = useState(0), [aj, setAj] = useState<Ajuste>(() => (inicial === "pericia" ? ajusteComPericia(inicial, escolha?.pericia, acoes.arsenal) : SEM_AJUSTE)), { postura } = p.estado;
  /** A que está em uso se encerra; a outra entra no lugar. */
  const assumir = (qual: "defensiva" | "ofensiva") => acoes.onComando({ t: "postura", id: p.id, qual: postura === qual ? null : qual });
  if (parte === "preparar") return <PrepararTurno ancora={ancora} folga={folga} p={p} bolso={bolso} acoes={acoes} guardar={escolha?.pa} onVoltar={() => setParte(null)} />;
  if (parte === "magias") return <TelaDeMagias key={parte} ancora={ancora} folga={folga} p={p} magias={magias} alturaDeAntes={alturaDoMenu} bolso={bolso} acoes={acoes} onVoltar={() => setParte(null)} />;
  const comum = { ancora, folga, titulo: p.nome, onVoltar: () => setParte(null), onFechar: acoes.onFechar };
  if (parte === "escapar" || parte === "pericia") {
    const pa = parte === "escapar" ? paDeEscapar(p.estado) : 1;
    return (
      <Moldura key={parte} {...comum} abaixo tipo="apo lx" sub={parte === "pericia" ? PROVAS.pericia.nome : undefined} refazer={`${aj.aberto}${aj.lista}`}
        {...(parte === "pericia" ? usarPericia({ sub: p.nome, pa, arsenal, aj, onAjuste: setAj, bolso, sair: () => setParte(null) }) : trocandoPericia({ acao: parte, arsenal, aj, onAjuste: setAj }))}>
        {parte === "escapar" && <AcaoEscolhida acao={parte} sub={presoPor ? `Contra ${presoPor.nome}` : undefined} pa={pa} bolso={bolso} />}
        <Teste acao={parte} quem={p} alvoId={parte === "escapar" ? presoPor?.id ?? null : null} pa={pa} aj={aj} onAjuste={setAj} bolso={bolso} acoes={acoes} />
      </Moldura>
    );
  }
  if (parte === "recarregar") return (
    <Moldura key={parte} {...comum} tipo="vc lx" sub="Recarregar">
      <div className="ats">{arsenal?.recargas.map((r) => <LinhaDaBolsa key={r.id} icone={r.icone} nome={r.nome} sub={`${r.atual}/${r.max}`} pa={r.pa} bolso={bolso} testid={`combate-recarregar-${r.id}`} onClick={() => void acoes.onRecarregar(r)} />)}</div>
    </Moldura>
  );
  if (parte === "sacar" && arsenal) {
    const { rapido, mochila } = arsenal.paraSacar, linha = (i: NaBolsa) => <LinhaDaBolsa key={i.id} icone={i.icone} nome={i.nome} sub={FAZ[i.faz]} pa={i.pa} bolso={bolso} testid={`combate-sacar-${i.id}`} onClick={() => acoes.onSacar(i)} />;
    return (
      <Moldura key={parte} {...comum} tipo="vc lx" sub="Sacar ou trocar">
        <div className={rapido.length + mochila.length > 8 ? "ats rol" : "ats"}>
          {rapido.length > 0 && <span className="mh">Acesso Rápido</span>}{rapido.map(linha)}
          {mochila.length > 0 && <span className="mh">Mochila</span>}{mochila.map(linha)}
        </div>
      </Moldura>
    );
  }
  const testar = (acao: "escapar" | "pericia") => { setAj(ajusteInicial(acao)); setParte(acao); };
  const levantar = acoes.onLevantar, temBolsa = !!arsenal && arsenal.paraSacar.rapido.length + arsenal.paraSacar.mochila.length > 0;
  return (
    <Moldura ancora={ancora} folga={folga} abaixo tipo="vc" titulo={p.nome} ler={ler} onFechar={acoes.onFechar}>
      {acoes.onPreferir && (
        <>
          <span className="mh sgh">Defesa automática</span>
          <div className="seg" role="group" aria-label="Defesa automática">
            {DEFESAS_PREFERIDAS.filter((d) => d === "esquivar" || d === "escolho" || d === p.defesaPreferida || !acoes.arsenal || acoes.arsenal.defesas.includes(d)).map((d) => <button key={d} type="button" className="u" aria-pressed={p.defesaPreferida === d} onClick={() => acoes.onPreferir!(d)} data-testid={`combate-preferida-${d}`}>{NOME_DA_PREFERIDA[d]}</button>)}
          </div>
        </>
      )}
      {!bolso.fora && acoes.onMaquina && <MarcaDeMaquina m={p.estado.maquina ?? null} onMudar={acoes.onMaquina} />}
      {((!bolso.fora && (p.estado.cond.sangrando || p.estado.cond.queimando)) || !!arsenal?.noChao.length) && <div className="ls" style={{ marginBottom: 0 }}>
        {arsenal?.noChao.map((a) => <Linha key={a.id} icone={<IconeDaOpcao o={{ icone: { arma: a.nome } }} tam={18} traco={1.7} />} nome={`Pegar ${semArmaBase(a.nome)}`} sub="No chão" {...conta(bolso, 1)} tipo="ja" onClick={() => acoes.onPegar(a.id)} />)}
        {!bolso.fora && <Socorro alvoId={p.id} bolso={bolso} acoes={acoes} />}</div>}
      {!bolso.fora && <LinhasDosEfeitos bolso={bolso} acoes={acoes} />}
      {(!bolso.fora || levantar || p.estado.cond.agarrado) && <div className="pzg">
        <span className="grp"><span>Movimento</span><Custo {...conta(bolso, 1 + (p.mov?.vezes ?? 0))} /></span>
        <div className="mbs t3">
          {levantar && <Ladrilho icone={pequeno(ArrowUpFromLine)} nome="Levantar" tipo="ja" onClick={levantar} custo={(p.mov?.vezes ?? 0) > 0 ? <Custo {...conta(bolso, 1)} /> : undefined} />}
          {(presoPor || p.estado.cond.agarrado) && <Ladrilho icone={pequeno(Unlink)} nome="Escapar" tipo="ja" onClick={() => testar("escapar")} custo={<Custo {...conta(bolso, paDeEscapar(p.estado))} />} />}
          {!bolso.fora && (Object.keys(ICONE) as FormaDeMover[]).filter((f) => f !== "magia").map((f) => <Ladrilho key={f} icone={pequeno(ICONE[f])} nome={NOME_DA_FORMA[f]} onClick={() => onArmar(f)} />)}
        </div>
      </div>}
      <div className="pzg">
        <span className="grp"><span>{bolso.fora ? "Ações" : "Preparo"}</span><Custo {...conta(bolso, 1)} /></span>
        <div className="mbs t3">
          <Ladrilho icone={pequeno(ShieldHalf)} nome="Postura defensiva" ativo={postura === "defensiva"} onClick={() => assumir("defensiva")} />
          <Ladrilho icone={pequeno(Flame)} nome="Postura ofensiva" ativo={postura === "ofensiva"} onClick={() => assumir("ofensiva")} />
          {!bolso.fora && <Ladrilho icone={pequeno(Hand)} nome="Interagir" onClick={um} />}
          {!!arsenal?.recargas.length && <Ladrilho icone={pequeno(RefreshCcw)} nome="Recarregar" onClick={() => (arsenal.recargas.length === 1 ? void acoes.onRecarregar(arsenal.recargas[0]) : setParte("recarregar"))}
            custo={arsenal.recargas.length === 1 && arsenal.recargas[0].pa === 2 ? <Custo {...conta(bolso, 2)} /> : undefined} />}
          {temBolsa && !bolso.fora && <Ladrilho icone={pequeno(ArrowLeftRight)} nome="Sacar ou trocar" onClick={() => setParte("sacar")} />}
          {acoes.arsenal && opcoesEmSi(acoes.arsenal).map((o) => (
            <Ladrilho key={o.chave} icone={<IconeDaOpcao o={o} tam={19} traco={1.6} />} nome={o.nome} tipo={ler.lendo(o) ? "lndo" : ""} onLer={ler.abrir(o)} onClick={() => acoes.onUsar(o)}
              custo={o.pa === 1 && !o.mana ? undefined : <Custo {...conta(bolso, o.pa)} mana={o.mana} />} />
          ))}
          <Ladrilho icone={pequeno(Dices)} nome="Usar Perícia" onClick={() => testar("pericia")} />
          {!bolso.livre && <Ladrilho icone={pequeno(Timer)} nome="Preparar turno" onClick={() => setParte("preparar")} />}
        </div>
      </div>
      {magias.length > 0 && (
        <div className="ls ent">
          <button type="button" className="u lg um" aria-label={`Magias, ${magias.length}`} data-testid="combate-magias" onClick={(e) => { setAlturaDoMenu(e.currentTarget.closest<HTMLElement>(".ctz")?.offsetHeight ?? 0); setParte("magias"); }}>
            {lucide(Sparkles)}<span><b>Magias</b></span><span className="qt">{magias.length}<ChevronRight size={16} strokeWidth={2} aria-hidden="true" /></span>
          </button>
        </div>
      )}
    </Moldura>
  );
}

const CD_INICIAL = 10;
/** Quem responde pelo sistema: a Tecnomagia de quem opera a máquina ou a CD dela. */
function MarcaDeMaquina({ m, onMudar }: { m: Maquina | null; onMudar: (m: Maquina | null) => void }) {
  const ciclo = m?.ciclo ? { ciclo: true as const } : {}, op = [["Não", !m, null], ["Operada", !!m && m.cd === null, { cd: null, ...ciclo }], ["Autônoma", !!m && m.cd !== null, { cd: m?.cd ?? CD_INICIAL, ...ciclo }]] as const;
  return (
    <>
      <span className="mh sgh">Máquina</span>
      <div className="seg" role="group" aria-label="Máquina">
        {op.map(([nome, on, novo]) => <button key={nome} type="button" className="u" aria-pressed={on} onClick={() => onMudar(novo)} data-testid={`combate-maquina-${nome.toLowerCase().replace(/[ãô]/g, "o")}`}>{nome}</button>)}
      </div>
      {m && m.cd !== null && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><span className="mh sgh">CD do sistema</span><Passo valor={m.cd} rotulo="CD do sistema" onMudar={(d) => onMudar({ ...m, cd: Math.max(1, Math.min(40, m.cd! + d)) })} /></div>}
    </>
  );
}

const NOME_DA_PREFERIDA: Record<DefesaPreferida, string> = { esquivar: "Esquivar", bloquear: "Bloquear", aparar: "Aparar", escolho: "Eu escolho" };

/** O nível escolhido na faixa de mira, para o topo do cartão. */
const nivelNaMira = (o: Opcao, { trazido }: AcoesDoCartao) => (o.magia?.niveis && trazido ? `Nível ${trazido.x.nivel}` : null);
const distancia = (metros: number | null) => (metros === null ? undefined : metros <= 1 ? "Ao seu lado" : formatarMetros(metros));

/** A magia escolhida para uma pessoa. Troca de magia, volta ao começo. */
function MagiaEscolhida(p: { o: Opcao; alvoId: string; quemId: string; mesmoLado: boolean; armas?: readonly Objeto[]; bolso: Bolso; acoes: AcoesDoCartao }) {
  const { o, acoes } = p, m = o.magia!, naMira = acoes.trazido?.chave === o.chave, [x, setX] = useState<Preparo>(() => (naMira ? acoes.trazido!.x : preparoInicial(m, m.naVertente)));
  return <CorpoDaMagia {...p} x={x} naMira={naMira} onMudar={(novo) => { setX(novo); if (naMira) acoes.onGuardar(novo); }} onConjurar={(pronto, f) => acoes.onConjurar(o, pronto, p.alvoId, f)} />;
}

/** O que muda na magia, contra o quê e o botão. */
export function CorpoDaMagia({ o, x, naMira, alvoId, quemId, mesmoLado, armas, impedido, semReacao, bolso, acoes, fontes, onMudar, onConjurar }: {
  /** Manada: de quem os alvos fogem ou se aproximam. */ fontes?: readonly { id: string; nome: string }[]; o: Opcao; x: Preparo; /** Nível, forma e centro já foram escolhidos na faixa. */ naMira: boolean; /** Em quem vai; sem isto, vai para o mapa. */ alvoId?: string; quemId: string; mesmoLado: boolean; armas?: readonly Objeto[];
  /** Por que o lugar não serve mais com estas escolhas. */ impedido?: string | null; semReacao?: boolean; bolso: Bolso; acoes: AcoesDoCartao; onMudar: (x: Preparo) => void; onConjurar: (x: Preparo, forca: number) => void;
}) {
  const m = o.magia!, testa = !semTestar(m, mesmoLado), rola = dadosDoUso(m).length > 0, periciaDoUso = m.slug === PUXAR ? "vigor" : "pontaria";
  const linha = noNivel(m, x.nivel, x.esferas), esferas = m.slug === ESFERAS, pontaria = acoes.arsenal?.pericias.find((p) => p.id === "pontaria")?.valor ?? 0;
  const tec = testaTecnomagia(m, x.protegido, !mesmoLado), surtos = surtosDoPreparo(m, x, bolso.livre), dadoDoPainel = maoDaMagia(quemId, m, x, !mesmoLado, acoes.ficha, bolso.livre, !!acoes.ficha && ehMagista(acoes.ficha)), notados = m.presenca ? acoes.aliados : undefined, focos = m.foco && alvoId ? acoes.emVoltaDe(alvoId) : undefined, reacao = pagaReacao(m);
  const custo = conta(bolso, reacao ? null : (o.pa ?? 0) - (x.carga ? 1 : 0) - surtos.urgencia);
  const max = m.quantidade ? Math.max(1, Math.min(m.quantidade.max ?? 999, m.quantidade.de === "pv" ? acoes.temPara.pv - 1 : acoes.temPara.mana - m.mana)) : undefined;
  const doUso = rola ? [
    ...(["corpo"] as const).map((id) => ({ nome: "Corpo", valor: acoes.arsenal?.atributos.find((a) => a.id === id)?.valor ?? 0 })), { nome: m.slug === PUXAR ? "Vigor" : "Pontaria", valor: acoes.arsenal?.pericias.find((a) => a.id === periciaDoUso)?.valor ?? 0 },
    ...ajustesDoTeste(acoes.estadoDe(quemId), { pericia: periciaDoUso, rodada: acoes.rodada }), ...daMagia(acoes.efeitos, quemId, periciaDoUso), ...(x.ajuste ? [{ nome: "Ajuste", valor: x.ajuste }] : []),
  ] : null;
  const dele = (nome: string, valor?: number) => <span>{nome} <b>{sinal(valor ?? 0)}</b></span>;
  return (
    <>
      <div className="mgx"><EscolhasDaMagia m={m} x={x} naMira={naMira} armas={armas} notados={notados} focos={focos} fontes={fontes} max={max} carga={acoes.carga} ficha={acoes.ficha} livre={bolso.livre} onMudar={onMudar} />{doUso && <div className="ajm"><span>Modificador</span><Passo tam={14} valor={x.ajuste ? sinal(x.ajuste) : "0"} rotulo="modificador" onMudar={(d) => onMudar({ ...x, ajuste: Math.max(-20, Math.min(20, (x.ajuste ?? 0) + d)) })} /></div>}{impedido && <p className="ntc imp">{impedido}</p>}</div>
      <div className="pf">
        {esferas ? !x.noObjeto && <span className="fm"><span>Cinética <b>{sinal(m.naVertente)}</b></span><span>Pontaria <b>{sinal(pontaria)}</b></span></span>
          : tec ? <span className="fm">{dele("Mente", acoes.arsenal?.atributos.find((a) => a.id === "mente")?.valor)}{dele("Tecnomagia", acoes.arsenal?.pericias.find((p) => p.id === "tecnomagia")?.valor)}</span>
          : doUso ? <Conta parcelas={doUso} /> : testa ? <span className="fm"><span>{m.teste} contra CD <b>{cdDe(m, m.naVertente)}</b></span></span> : null}
        <span className="pfb">
          <BotaoDeRolar className="botao botao--solid" disabled={acoes.ocupada || !!impedido} mao={esferas && !x.noObjeto ? { tokenId: quemId, dados: [{ lados: 10, cor: "#00d4ff" }, ...maoDosSurtos(acoes.ficha, surtos)] } : dadoDoPainel} data-testid="combate-conjurar"
            onRolar={(f) => onConjurar({ ...x, surtos, ...(armas?.length ? { arma: x.arma ?? armas[0].id } : {}), ...((notados ?? fontes)?.length ? { quem: x.quem && (notados ?? fontes)!.some((q) => q.id === x.quem) ? x.quem : (notados ?? fontes)![0].id } : {}) }, f)}>{m.arsenal ?? "Conjurar"}<Custo {...custo} falta={custo.falta || semReacao} reacao={reacao && !bolso.fora} mana={linha.mana + (m.quantidade?.de === "mana" ? x.quantidade : 0)} /></BotaoDeRolar>
        </span>
      </div>
    </>
  );
}

/** Quem está ao lado do alvo e também pode levar um disparo da Rajada. */
export interface Vizinho { token: TokenApresentacao; metros: number; /** Do alvo até ele. */ doAlvo: number; /** Encostado no alvo; os outros só entram quando a arma reparte a Rajada. */ colado: boolean; /** Onde o token está no palco. */ lugar: { x: number; y: number; raio: number } | null; costas: LugarDasCostas | null }
/** O Ataque Secundário entra na lista como mais uma opção. */
const SEGUNDA = "secundario:";

/** Um nome da Rajada (a desvantagem, a dispensa ou a habilidade da arma); parar em cima mostra a regra. */
function RegraDaRajada({ texto, regra, tom, testid }: { texto: string; regra: string | null | undefined; tom: "am" | "ok"; testid: string }) {
  const { alvo, dica } = useDicaPortal(regra, { frase: true });
  return <span className={tom} data-testid={testid} {...(regra ? alvo : {})}>{texto}{regra && dica}</span>;
}

/** As dicas da linha da arma: a do VTT, por baixo, para o nome continuar à vista. */
const DICA_DA_ARMA = { lado: "abaixo", noInicio: true } as const;
/** A soma do ataque com o ícone de acerto; parar em cima abre a conta. */
function Acerto({ soma, conta }: { soma: string; conta: string }) {
  const { alvo, dica } = useDicaPortal(conta, DICA_DA_ARMA);
  return <span className="mpa" {...alvo}><Target size={12} strokeWidth={2} aria-hidden="true" /><span>{soma}</span>{dica}</span>;
}

/** A munição na linha da arma é o botão: recarrega e, até a próxima ação, desfaz. Sem munição para repor, o ícone fica apagado e o balão diz por quê. `antes`: o que vem na frente, para os dois ficarem alinhados. */
function BotaoDaMunicao({ antes, o, vazia, recarga, semFonte, bolso, acoes }: { antes: ReactNode; o: Opcao; vazia: boolean; recarga: Recarga | null; /** Por que não dá para recarregar. */ semFonte: string | null; bolso: Bolso; acoes: AcoesDoCartao }) {
  const agora = { conta: `${o.municao!.atual}/${o.municao!.max}`, vazia, semFonte, pa: recarga?.pa ?? null, origem: recarga?.origem ?? "" };
  // Enquanto o servidor responde, a linha não muda pela metade.
  const [indo, setIndo] = useState<typeof agora | null>(null), x = indo ?? agora, desfaz = x.pa === null && !x.semFonte;
  const mandar = () => { if (indo || semFonte) return; setIndo(agora); void (recarga ? acoes.onRecarregar(recarga, true) : acoes.onDesfazerRecarga()).finally(() => setIndo(null)); };
  const { alvo, dica } = useDicaPortal(x.semFonte ?? (desfaz ? "Desfazer" : <>Recarregar {x.origem}<Custo {...conta(bolso, x.pa)} /></>), DICA_DA_ARMA);
  return (
    <span className="mnl">
      {antes && <i aria-hidden="true">{antes}</i>}
      <button type="button" {...alvo} className={`u mun${x.vazia ? " am" : ""}${x.semFonte ? " sf" : ""}`} aria-busy={!!indo} aria-disabled={!!x.semFonte || undefined} onClick={mandar} data-testid={`combate-municao-${o.opcaoId}`}
        aria-label={x.semFonte ? `${o.nome}, ${x.conta}. ${x.semFonte}` : desfaz ? `Desfazer a recarga de ${o.nome}` : `Recarregar ${o.nome} ${x.origem}, ${x.conta}${bolso.fora ? "" : `, ${x.pa} PA`}`}>
        <IconeDaMunicao o={o} tam={13} />{x.conta}{desfaz ? <Undo2 size={12} strokeWidth={2.2} aria-hidden="true" /> : <RefreshCcw size={12} strokeWidth={2.2} aria-hidden="true" />}
      </button>
      {dica}
    </span>
  );
}

/** Do outro lado: com o que atacar, da arma que alcança para a que não alcança. */
export function CartaoDoAlvo({ ancora, folga, aEsquerda, costas, alvoId, nome, token, metros, bolso, acoes, quem, vizinhos, inicial, acaoInicial, periciaInicial, onEscolher, onVerRetrato, onEficaz }: {
  onVerRetrato?: () => void; /** Onde a linha até o alvo passa do alcance eficaz do ataque escolhido, em metros; `null` = não passa. */ onEficaz: (metros: number | null) => void;
  ancora: { x: number; y: number }; folga: number; alvoId: string; nome: string; token: TokenApresentacao; metros: number; bolso: Bolso; acoes: AcoesDoCartao;
  quem: Participante; vizinhos: Vizinho[]; /** O cartão abre do lado oposto a quem ataca. */ aEsquerda: boolean; /** Onde o arco das costas fica no palco. */ costas: LugarDasCostas | null;
  /** Veio do atalho: a arma já entra escolhida. */ inicial: string | null; /** Veio da ficha: Agarrar, Fintar, Mirar… já aberta. */ acaoInicial?: AcaoDaProva | null; periciaInicial?: string;
  /** A barra acende a arma escolhida aqui. */ onEscolher: (chave: string | null) => void;
}) {
  const perto = metros <= 1, { arsenal } = acoes, ler = useLerNoCartao(acoes);
  const [acao, setAcao] = useState<AcaoDaProva | null>(acaoInicial ?? null);
  const atalhos = arsenal ? atalhosDaBarra(arsenal) : [];
  const [uso, setUso] = useState<string | null>(inicial), /** Na mão ou arremessada, quando os dois alcançam. */ [modo, setModo] = useState<string | null>(null);
  const opcoes = (arsenal ? [...(acoes.esferas ? [{ opcao: acoes.esferas, fora: metros > 12 }] : []), ...acoes.materia.map((x) => { const opcao = noAlcance(x, metros); return { opcao, fora: !opcao.cabeA(metros) }; }), ...opcoesContra(arsenal, metros)] : [])
    .map((x) => (uso === x.opcao.chave || uso === SEGUNDA + x.opcao.chave ? { ...x, opcao: noModo(x.opcao, modo) } : x));
  // Depois de um golpe com arma leve, outra arma leve bate de novo no mesmo alvo.
  const { leve, secundario } = quem.estado;
  const segundas = arsenal && leve?.alvos.includes(alvoId) ? opcoes.filter((x) => x.opcao.golpe?.leve && (x.opcao.opcaoId !== leve.arma || leve.mesma) && !x.fora).map((x) => ({ ...x, opcao: { ...x.opcao, chave: SEGUNDA + x.opcao.chave, pa: 1 } })) : [];
  const [escolhidos, setRaj] = useState<Record<string, number> | null>(null);
  const [aj, setAj] = useState<Ajuste>(() => (acaoInicial ? ajusteComPericia(acaoInicial, periciaInicial, acoes.arsenal) : SEM_AJUSTE));
  // Rajada Elemental, Ricochete e Cama Elástica.
  const [el, setEl] = useState<Preparo | null>(null), [desvio, setDesvio] = useState<{ por: "ricochete" | "cama"; i: number } | null>(null), [metal, setMetal] = useState(false);
  /** As habilidades da arma: quais estão ligadas e quem mais elas alcançam. */
  const [marcadas, setMarcadas] = useState<string[] | null>(null), [junto, setJunto] = useState<Record<string, number>>({});
  const limpar = () => { setModo(null); setMarcadas(null); setJunto({}); setRaj(null); setAj(SEM_AJUSTE); setEl(null); setDesvio(null); setMetal(false); };
  useEffect(() => { setUso(inicial); limpar(); if (inicial) setAcao(null); }, [inicial]);
  const escolher = (chave: string | null) => { ler.fechar(); setUso(chave); limpar(); setAcao(null); onEscolher(chave?.startsWith(SEGUNDA) ? null : chave); };
  /** A Rajada, as habilidades e a perícia são do jeito que ficou para trás. */
  const usarModo = (m: string) => { setModo(m); setMarcadas(null); setJunto({}); setRaj(null); setDesvio(null); setAj((a) => (a.pericia ? { ...a, pericia: undefined, atributo: undefined } : a)); };
  const testar = (a: AcaoDaProva | null) => { setAcao(a); setAj(a ? ajusteInicial(a) : SEM_AJUSTE); };
  const escolhida = [...segundas, ...opcoes].find((x) => x.opcao.chave === uso && (x.opcao.golpe || x.opcao.magia)) ?? null, golpe = escolhida?.opcao.golpe, orbe = golpe?.esferas, segunda = !!escolhida?.opcao.chave.startsWith(SEGUNDA);
  // As Esferas sempre contam quantas saem.
  const raj = escolhidos ?? (orbe && golpe.temRajada ? { [alvoId]: 1 } : null);

  // ── A conta do ataque escolhido ───────────────────────────────────
  const doRaj = raj ?? { [alvoId]: 1 }, disparos = Object.values(doRaj).reduce((x, n) => x + n, 0);
  const hab = golpe?.modelo ? naHabilidade({ golpe, quem, alvoId, metros, segunda, marcadas, junto, perto: vizinhos, efeitos: acoes.daCena, noCone: (id, m) => acoes.noCone(id, m).ids }) : null;
  const alvos = hab?.alvos ?? doRaj, cone = hab?.cone ? acoes.noCone(alvoId, hab.cone).pontos : null;
  const projetil = !!golpe && !golpe.corpoACorpo && !orbe && !golpe.elemental && ehProjetilFisico(golpe.subtipo), rebate = projetil && disparos === 1;
  const paredes = rebate ? acoes.ricochetes(alvoId) : null, cama = rebate ? acoes.cama(alvoId) : null;
  const superficie = !rebate || !desvio ? null : desvio.por === "cama" ? cama : paredes?.[desvio.i % Math.max(1, paredes.length)] ?? null;
  const elemental = golpe?.elemental, preparo = elemental && escolhida?.opcao.magia ? el ?? (acoes.trazido?.chave === escolhida.opcao.chave ? acoes.trazido.x : preparoInicial(escolhida.opcao.magia, elemental.vertente)) : null;
  const surtos = preparo ? surtosDoPreparo(escolhida!.opcao.magia!, preparo, bolso.livre) : null, impacto = surtos?.impacto ? impactoNaMagia(escolhida!.opcao.magia!, preparo!.escolha, false, acoes.ficha) : null;
  /** Veio da faixa de mira: fechar volta para ela, e só a Rajada mantém a linha da opção. */
  const daMira = !!escolhida && acoes.trazido?.chave === escolhida.opcao.chave, soMagia = daMira && !golpe;
  const metrosDe = (id: string) => (id === alvoId ? (superficie ? Math.round(superficie.metros) : metros) : vizinhos.find((v) => v.token.id === id)?.metros ?? metros);
  const eficaz = acao || hab?.alvos || superficie ? null : fimDoEficaz(golpe, metros);
  useEffect(() => { onEficaz(eficaz); return () => onEficaz(null); }, [eficaz, onEficaz]);
  const atributo = arsenal?.atributos.find((x) => x.id === (aj.atributo ?? golpe?.atributo)), pericia = arsenal?.pericias.find((x) => x.id === (aj.pericia ?? golpe?.pericia));
  /** A distância é de cada alvo, e com ela a dispensa da Rajada. */
  const efeitos = golpe ? Object.keys(alvos).map((id) => golpe.rajada(disparos, metrosDe(id))).filter((e, i, l) => l.findIndex((x) => x.penalidade === e.penalidade && x.dispensa === e.dispensa) === i) : [];
  // O teste é um só, mas os modificadores são de cada alvo: um pode estar de costas e o outro não.
  const deTras = acoes.pelasCostas(alvoId), quais = Object.keys(alvos), muitos = quais.length > 1, cego = (id: string) => cegoContra(aj, id, acoes.pelasCostas(id));
  const trocarCego = (id: string) => setAj((a) => trocarCegoContra(a, id, acoes.pelasCostas(id)));
  const arcoAceso = acao ? ehOfensiva(acao) && deTras && comPontoCego(aj, deTras) : (!escolhida || !!golpe) && deTras && cego(alvoId);
  /** Com um alvo só, o interruptor de sempre. */
  const ajDoAlvo: Ajuste = { ...aj, cego: aj.cegos?.[alvoId] }, mudarDoAlvo = () => trocarCego(alvoId);
  // Com a Rajada na mão, os encostados podem virar alvo: o cartão abre sem cobrir nenhum deles.
  const ficam = golpe?.temRajada && !segunda && golpe.disparosMax > 1 ? vizinhos.filter((v) => v.colado && v.lugar) : [], meio = costas?.x ?? 0;
  const livrar = costas && ficam.length ? { d: Math.max(...ficam.map((v) => v.lugar!.x - meio + v.lugar!.raio + 6)), e: Math.max(...ficam.map((v) => meio - v.lugar!.x + v.lugar!.raio + 6)) } : undefined;
  const juntos = vizinhos.filter((v) => v.token.id in alvos && v.token.id !== alvoId);
  const corpo = golpe ? ajustesDoGolpe(quem.estado, quais.map((id) => ({ id, estado: acoes.estadoDe(id), pontoCego: cego(id) })), { pericia: pericia?.id ?? null, perto: golpe.corpoACorpo, quemId: quem.id, rodada: acoes.rodada, atributo: atributo?.id, arma: golpe.armaInstanceId }) : null;
  // O que as magias que já valem põem ou tiram deste dano.
  const extrasDo = (g: Golpe) => {
    const arremesso = g.materia?.arremesso ?? (!g.corpoACorpo && !g.esferas && !g.elemental && ehDeArremesso(g.subtipo));
    return [...extrasDoRevestimento(acoes.efeitos, quem.id, g.esferas || g.elemental ? undefined : g.corpoACorpo || arremesso ? g.armaInstanceId : g.municaoId ?? undefined, acoes.rodada),
      ...extrasDoAtaque(acoes.efeitos, quem.id, { rodada: acoes.rodada, corpoACorpo: g.corpoACorpo, arremesso }), ...extraDaFlecha(g)];
  };
  const extras: DadoExtra[] = golpe ? [...(danoDaArea(hab?.ativas) ? [] : extrasDo(golpe)), ...(hab?.extras ?? []), ...(impacto ? [{ nome: "Impacto", sinal: 1 as const, lados: impacto.lados, mod: 0, efeitoId: null }] : [])] : [];
  /** O número em cima, o tipo embaixo e, por último, o que as magias somam. */
  const danoDe = (valor: string, tipo: string | null | undefined, mais: DadoExtra[], metade = false) => (
    <span className="dnc" data-testid="combate-dano"><span className="dnv"><b>{valor}</b>{tipo ? nomeDoDano(tipo) : "dano"}</span>
      {mais.map((e) => { const x = textoDoExtra(e); return <span key={e.nome} className="dnv ex"><b>{x.conta}</b>{x.de}</span>; })}
      {metade && <span className="dnv ex"><b>metade</b>Dispersão</span>}</span>
  );
  const subtipoDoDano = !golpe ? null : orbe ? "contundente" : preparo ? (preparo.carga === "tipo" && acoes.carga?.subtipo) || RAJADAS[preparo.escolha]?.subtipo : danoDaArea(hab?.ativas)?.subtipo ?? golpe.tipoDano;
  const giro = projetil && Object.keys(alvos).some((id) => acoes.giro(id, id === alvoId ? superficie : null)), chaves = golpe ? acoes.chavesDe(pericia?.id ?? null) : [];
  /** Só o que vem além de Atributo (ou Vertente) e Perícia: esses a linha da arma já mostra. */
  const parcelasContra = (id: string) => golpe ? [
    ...(segunda ? [{ nome: "Secundário", valor: golpe.corpoACorpo ? -1 : -2 }] : []),
    ...daMagia(acoes.efeitos, quem.id, pericia?.id ?? null), ...doLaplace(acoes.efeitos, quem.id), ...parcelasDasChaves(chaves, aj.chaves), ...(golpe.corpoACorpo ? [] : ajustesDaArma(golpe.modelo, metrosDe(id))),
    ...(superficie && desvio?.por === "cama" ? [{ nome: "Cama Elástica", valor: -1 }] : []), ...(giro ? [{ nome: "Barreira Giratória", valor: penalidadeDoGiro(golpe.subtipo) }] : []),
    ...ajustesDoAtaque({ corpoACorpo: golpe.corpoACorpo, correu: quem.correu, distancia: hab?.alvos ? 0 : Math.min(0, golpe.distancia(metrosDe(id))), rajada: golpe.rajada(disparos, metrosDe(id)).penalidade, corpo: corpo!.contra[quais.indexOf(id)].ajustes, ajuste: aj.mod }),
  ] : [];
  const contas = emComum(quais.map(parcelasContra), (q) => muitos && daCriatura(q));
  /** O que só vale com este alvo, e o interruptor do Ponto cego dele. */
  const doAlvo = (id: string, nomeDele: string) => (
    // Oculto, o +1 vale sem o interruptor: aí ele entra escrito.
    <>{contas.proprias[quais.indexOf(id)].filter((q) => q.nome !== "Ponto cego" || !cego(id)).map((q) => <small key={q.nome}>{q.nome} {sinal(q.valor)}</small>)}
      {(cego(id) || ((acoes.pelasCostas(id) || aj.aberto) && !contas.proprias[quais.indexOf(id)].some((q) => q.nome === "Ponto cego"))) && <PontoCegoDoAlvo on={cego(id)} nome={nomeDele} onClick={() => trocarCego(id)} testid={`combate-cego-${id}`} />}</>
  );
  const rosto = (t: TokenApresentacao) => <span className="ps"><Retrato token={t} lado={t.lado === "pj" ? "pj" : "pn"} /></span>;
  const cor = (t: TokenApresentacao) => estiloVar({ "--k": corDoLado(t.lado) });
  const nosAlvos = [token, ...vizinhos.map((v) => v.token)].filter((t) => t.id in alvos);
  const marcas = quem.estado.marcas.filter((m) => m.contra === alvoId && m.ate >= acoes.rodada), mira = marcas.find((m) => m.id.startsWith("mira:"))?.valor ?? 0, fintou = marcas.some((m) => m.id.startsWith("finta:"));
  const podeMirar = mira < 2 && opcoes.some((x) => !x.fora && x.opcao.golpe && !x.opcao.golpe.corpoACorpo), dele = acoes.estadoDe(alvoId).cond;
  const podeEstrangular = quem.estado.agarra === alvoId && !!(dele.imobilizado || dele.atordoado);
  const semMunicao = !!golpe && !!escolhida!.opcao.municao && golpe.disparosMax < 1 && !jaGastouAutonomia(acoes.efeitos, quem.id, escolhida!.opcao.opcaoId, acoes.rodada), longeDemais = !!superficie && !escolhida!.opcao.cabeA(Math.round(superficie.metros));

  // Com mais de seis, a lista se divide; escolhida uma, fica só ela.
  const grupos: { nome: string; itens: typeof opcoes }[] = escolhida ? [{ nome: "", itens: [escolhida] }] : opcoes.length <= 6 ? [{ nome: "", itens: opcoes }] : [
    { nome: "Armas", itens: opcoes.filter((x) => !x.fora && x.opcao.categoria !== "conjurar") }, { nome: "Magias", itens: opcoes.filter((x) => !x.fora && x.opcao.categoria === "conjurar") },
    { nome: "Fora do alcance", itens: opcoes.filter((x) => x.fora) },
  ].filter((g) => g.itens.length > 0);

  const rajada = () => {
    if (!golpe?.temRajada || !escolhida || segunda || hab?.cone) return null;
    const X = golpe.disparosMax, { municao } = escolhida.opcao, varios = Object.keys(alvos).length > 1, livres = vizinhos.filter((v) => (v.colado || golpe.reparte) && !(v.token.id in alvos) && escolhida.opcao.cabeA(v.metros));
    const poe = (id: string, n: number) => setRaj((r) => repartir(r ?? raj ?? {}, id, id === alvoId ? Math.max(1, n) : n, X));
    const passo = (id: string) => <Passo valor={alvos[id]} rotulo="disparos" onMudar={(d) => poe(id, alvos[id] + d)} />;
    return (
      <div className="rjv">
        <div className="rjt">
          {orbe ? <span className="rjb">Disparar</span> : <button type="button" className="u rjb" aria-pressed={!!raj} disabled={X < 2} onClick={() => setRaj(raj ? null : { [alvoId]: X })} data-testid="combate-rajada"><span className="swv" aria-pressed={!!raj}><i /></span>Rajada</button>}
          {!raj && <small>{X < 2 ? "munição para 1 disparo" : `até ${X} disparos`}</small>}
          {raj && !varios && <>{passo(alvoId)}<small>{orbe ? "esferas" : "disparos"}</small></>}
        </div>
        {raj && varios && nosAlvos.map((t) => <div key={t.id} className="rjl" style={cor(t)}>{rosto(t)}<span className="rjm"><b>{t.nome}</b>{doAlvo(t.id, t.nome)}</span>{passo(t.id)}</div>)}
        {/* Cada alvo leva ao menos um disparo: com todos repartidos, não cabe mais ninguém. */}
        {raj && livres.length > 0 && Object.keys(alvos).length < X && (
          <div className="rjd"><small>Dividir com</small>
            <div className="rjq">{livres.map((v) => <button key={v.token.id} type="button" className="u" style={cor(v.token)} onClick={() => poe(v.token.id, 1)}>{rosto(v.token)}<span>{v.token.nome}</span></button>)}</div>
          </div>
        )}
        {raj && (
          <div className="rjn">
            <span className="rjr">
              {efeitos.map((e) => (e.penalidade ? <RegraDaRajada key="menos" texto={`${sinal(e.penalidade)} no teste`} regra={e.regra} tom="am" testid="combate-rajada-regra" />
                : e.dispensa && <RegraDaRajada key={e.dispensa} texto={e.dispensa} regra={e.regra} tom="ok" testid="combate-rajada-regra" />))}
              {golpe.reparte && <RegraDaRajada texto={golpe.reparte.nome} regra={golpe.reparte.regra} tom="ok" testid="combate-rajada-reparte" />}
            </span>
            {orbe && <span>Restam {X} → {X - disparos}</span>}
            {municao && <span>Munição {municao.atual} → {Math.max(0, municao.atual - disparos * golpe.municaoPorDisparo)}</span>}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
    {costas && <ArcoDasCostas {...costas} aceso={arcoAceso} />}
    {!acao && juntos.map((v) => v.lugar && <span key={v.token.id} className="cbt-alvo al" style={{ left: v.lugar.x - v.lugar.raio, top: v.lugar.y - v.lugar.raio, width: v.lugar.raio * 2, height: v.lugar.raio * 2 }} aria-hidden="true" data-testid={`combate-tambem-${v.token.id}`} />)}
    {!acao && juntos.map((v) => v.costas && <ArcoDasCostas key={`c${v.token.id}`} {...v.costas} aceso={acoes.pelasCostas(v.token.id) && cego(v.token.id)} />)}
    {cone && <ConeNoPalco pontos={cone} />}
    <Moldura ancora={ancora} folga={folga} livrar={livrar} aEsquerda={aEsquerda} tipo="of lx" ler={ler} voltaAMirar={daMira} onFora={daMira ? () => {} : undefined} titulo={nome} sub={[distancia(metros), soMagia && nivelNaMira(escolhida.opcao, acoes)].filter(Boolean).join(" · ")} refazer={`${uso}${modo}${!!raj}${Object.keys(alvos).length}${aj.aberto}${aj.lista}${acao}${preparo?.escolha}${JSON.stringify(preparo?.surtos ?? null)}${desvio?.por}${longeDemais}${quais.map((id) => `${acoes.pelasCostas(id)}${cego(id)}`)}${hab?.ativas}${hab?.notas.length}${JSON.stringify(junto)}`}
      onVoltar={soMagia ? undefined : escolhida ? () => escolher(null) : acao ? () => testar(null) : undefined} onFechar={acoes.onFechar}
      {...(acao === "pericia" ? usarPericia({ sub: nome, pa: PROVAS.pericia.pa, arsenal, aj, onAjuste: setAj, bolso, sair: () => testar(null) }) : acao ? trocandoPericia({ acao, arsenal, aj, onAjuste: setAj })
        : golpe && escolhida ? trocandoPericia({ nome: segunda ? "Ataque Secundário" : escolhida.opcao.nome, daAcao: { pericia: golpe.pericia, atributo: golpe.atributo }, vertente: orbe?.vertente ?? elemental?.vertente, arsenal, aj, onAjuste: setAj }) : {})}>
      {!arsenal && <p className="ntc">Carregando…</p>}
      {opcoes.length > 0 && !acao && !soMagia && (
        <div className={!escolhida && opcoes.length + segundas.length > 7 ? "ats rol" : "ats"}>
          {(escolhida ? [] : segundas).map(({ opcao: o }) => (
            <LinhaDeAcao key={o.chave} tipo={`s2a${ler.lendo(o) ? " lndo" : ""}`} onContextMenu={ler.abrir(o)} onClick={() => escolher(o.chave)} data-testid={`combate-opcao-${o.chave}`}
              icone={<IconeDaOpcao o={o} tam={21} tamArma={22} traco={1.6} />} nome="Ataque Secundário" sub={<><small>{secundario ? "Já usado nesta rodada" : o.nome}</small>{!secundario && <small>{o.golpe!.corpoACorpo ? "–1" : "–2"} no teste</small>}</>}
              valor={o.golpe!.danoSemCorpo && danoDe(o.golpe!.danoSemCorpo, o.golpe!.tipoDano, extrasDo(o.golpe!))} custo={<Custo {...conta(bolso, 1)} />} />
          ))}
          {grupos.flatMap((g) => [
            g.nome && <span key={g.nome} className="mh">{g.nome}</span>, ...g.itens.map(({ opcao: o, fora: longe }) => {
            const tecla = atalhos.findIndex((x) => x.chave === o.chave) + 1, on = escolhida?.opcao === o, fora = longe && !(on && hab?.alvos && metros <= (hab.cone ? hab.cone + 1 : METROS_DA_VARREDURA)), vazia = !!o.golpe && !!o.municao && o.golpe.disparosMax < 1;
            const dano = on && preparo ? danoDaRajada(preparo.escolha, elemental!.vertente) : on && segunda ? golpe!.danoSemCorpo : on && golpe ? danoDaArea(hab?.ativas) ? danoDaArea(hab?.ativas)!.dado : golpe.dano(alvos[alvoId], metros, disparos, hab?.ativas) : o.golpe?.dano(1, metros) ?? o.dano;
            const recibo = o.municao && quem.estado.recarga?.arma === o.opcaoId && acoes.ficha && desfazerRecarga(acoes.ficha, quem.estado.recarga.itens) ? quem.estado.recarga : null, recarga = recibo ? null : o.municao && arsenal?.recargas.find((r) => r.id === o.opcaoId) || null;
            // Escolhida, vale o que o ajuste trocou; na lista, o que a arma pede.
            const g = o.golpe && !o.golpe.esferas && !o.golpe.elemental ? o.golpe : null, dela = g && (on ? { a: atributo, p: pericia } : { a: arsenal?.atributos.find((x) => x.id === g.atributo), p: arsenal?.pericias.find((x) => x.id === g.pericia) });
            const teste = dela?.a && dela.p ? testeDaArma(dela.a, dela.p) : o.teste ?? o.alcance, contaDoAcerto = dela?.a && dela.p ? `Acerto: ${dela.a.nome} ${sinal(dela.a.valor)} + ${dela.p.nome} ${sinal(dela.p.valor)}` : null;
            // No Ataque Secundário, o nome da arma já ocupa a linha: a munição só vira botão quando acaba.
            const semFonte = (!recibo && !!o.municao && arsenal?.semRecarga[o.opcaoId]) || null;
            const mexe = (!!recibo || !!recarga || !!semFonte) && !fora && (!(on && segunda) || vazia), primeiro = on && segunda ? o.nome : teste;
            // A soma do ataque leva o ícone de acerto; "Contra a defesa", a CD ou o alcance vão só escritos.
            const comeco = primeiro ? (contaDoAcerto && !(on && segunda) ? <Acerto soma={primeiro} conta={contaDoAcerto} /> : <span className="mpa"><span>{primeiro}</span></span>) : null, bolinha = comeco && <span className="bol" aria-hidden="true" />, antes = on && segunda ? null : <>{comeco}{bolinha}</>;
            return (
              <LinhaDeAcao key={o.chave} on={on} tipo={[fora && "lg0", ler.lendo(o) && "lndo"].filter(Boolean).join(" ")} aria-pressed={o.golpe || (o.magia && !doArsenalNoMapa(o)) ? on : undefined} data-testid={`combate-opcao-${o.chave}`} onContextMenu={ler.abrir(o)}
                  onClick={() => (o.golpe || (o.magia && !doArsenalNoMapa(o)) ? escolher(on ? null : o.chave) : acoes.onUsar(o, alvoId))}
                  icone={<><IconeDaOpcao o={o} tam={21} tamArma={22} traco={1.6} />{tecla > 0 && <kbd>{tecla}</kbd>}</>} nome={on && segunda ? "Ataque Secundário" : o.nome}
                  sub={fora ? <small className="am">Fora do alcance</small> : mexe ? <small className="mln">{antes ?? "\u00a0"}</small> : vazia || o.semCarga ? <small className="am">Sem munição</small>
                    : <small className="mln">{comeco}{o.municao && bolinha}{o.municao && <span className="mpa fx"><IconeDaMunicao o={o} tam={13} />{`${o.municao.atual}/${o.municao.max}`}</span>}</small>}
                  valor={dano && (on && golpe ? danoDe(dano, subtipoDoDano, extras, !cone && golpe.dispersao?.(metrosDe(alvoId)) === "longe") : danoDe(dano, danoDaOpcao(o), o.golpe ? extrasDo(o.golpe) : [], !fora && o.golpe?.dispersao?.(metros) === "longe"))}
                  custo={!bolso.fora && <Custo {...conta(bolso, o.magia && pagaReacao(o.magia) ? null : o.pa)} reacao={!!o.magia && pagaReacao(o.magia)} mana={o.mana} />}>
                {mexe && <BotaoDaMunicao antes={antes} o={o} vazia={vazia} recarga={recarga} semFonte={semFonte} bolso={bolso} acoes={acoes} />}
                {on && o.outro?.golpe && golpe && (
                  <div className="seg" role="group" aria-label="Como atacar">
                    {[golpe, o.outro.golpe].sort((x, y) => Number(y.corpoACorpo) - Number(x.corpoACorpo)).map((g) => (
                      <button key={g.modo} type="button" className="u" aria-pressed={g.modo === golpe.modo} onClick={() => usarModo(g.modo!)} data-testid={`combate-modo-${g.modo}`}>{g.corpoACorpo ? "Corpo a corpo" : "Arremesso"}</button>
                    ))}
                  </div>
                )}
                {on && rajada()}
              </LinhaDeAcao>
            );
          })])}
        </div>
      )}
      {escolhida?.opcao.magia && !golpe && <MagiaEscolhida key={escolhida.opcao.chave} o={escolhida.opcao} alvoId={alvoId} quemId={quem.id} mesmoLado={false} bolso={bolso} acoes={acoes} />}
      {escolhida && golpe && arsenal && (
        <>
          {hab && <HabilidadesDaArma h={hab} slug={golpe.modelo?.slug} longe={!golpe.corpoACorpo} deslocou={!!quem.mov} junto={junto} onMarcar={(l) => { setMarcadas(l); setJunto({}); }} onJuntar={setJunto} />}
          {preparo && <div className="mgx"><EscolhasDaMagia noAtaque m={escolhida.opcao.magia!} x={preparo} carga={acoes.carga} ficha={acoes.ficha} livre={bolso.livre} onMudar={(novo) => { setEl(novo); if (daMira) acoes.onGuardar(novo); }} /></div>}
          {preparo?.escolha === 2 && <Interruptor icone={<Magnet size={16} strokeWidth={1.8} aria-hidden="true" />} nome="Portando metal ou molhado" valor="+1d6" on={metal} onClick={() => setMetal((v) => !v)} testid="combate-metal" />}
          {paredes && <Interruptor icone={<IconeDaMagia magia="cinetica_ricochete" tam={16} traco={1.8} />} nome="Ricochetear" valor={paredes.length ? undefined : "Nenhuma superfície"} on={desvio?.por === "ricochete"} onClick={() => paredes.length && setDesvio((d) => (d?.por === "ricochete" ? null : { por: "ricochete", i: 0 }))} testid="combate-ricochete" />}
          {desvio?.por === "ricochete" && paredes && paredes.length > 1 && <div className="ajm"><span>Superfície</span><Passo tam={14} valor={`${(desvio.i % paredes.length) + 1}/${paredes.length}`} rotulo="superfície" onMudar={(d) => setDesvio({ por: "ricochete", i: (desvio.i + d + paredes.length) % paredes.length })} /></div>}
          {cama && <Interruptor icone={<BrickWall size={16} strokeWidth={1.8} aria-hidden="true" />} nome="Rebater na Cama Elástica" valor="–1" on={desvio?.por === "cama"} onClick={() => setDesvio((d) => (d?.por === "cama" ? null : { por: "cama", i: 0 }))} testid="combate-cama" />}
          {longeDemais && <p className="ntc">Por esse caminho são {formatarMetros(Math.round(superficie!.metros))}: fora do alcance</p>}
          <Chaves chaves={chaves} aj={aj} onMudar={setAj} />
          {muitos && !raj && nosAlvos.some((t) => acoes.pelasCostas(t.id) || cego(t.id) || aj.aberto || contas.proprias[quais.indexOf(t.id)].length > 0) && (
            <div className="alvs">{nosAlvos.map((t) => <div key={t.id} className="rjl" style={cor(t)}>{rosto(t)}<span className="rjm"><b>{t.nome}</b>{doAlvo(t.id, t.nome)}</span></div>)}</div>
          )}
          {!muitos && <PontoCegoPelasCostas aj={ajDoAlvo} atras={deTras} onMudar={mudarDoAlvo} />}
          {aj.aberto && (
            <AjustesDaRolagem arsenal={arsenal} aj={aj} atributo={atributo?.id} pericia={pericia?.id} semAtributo={!!orbe || !!elemental} onMudar={setAj}>
              {!muitos && <PontoCegoNoAjuste aj={ajDoAlvo} atras={deTras} onMudar={mudarDoAlvo} />}
            </AjustesDaRolagem>
          )}
          <div className="pf">
            <Conta parcelas={contas.comuns} />
            <span className="pfb">
              <BotaoDeAjustar aj={aj} onMudar={setAj} />
              <BotaoDeRolar className="botao botao--solid" disabled={semMunicao || longeDemais || acoes.ocupada} data-testid="combate-atacar"
                mao={{ tokenId: quem.id, dados: [...maoDoTeste(quem.lado === "pj" ? "#00d4ff" : "#ff6b7d", arsenal.magista), ...(surtos ? maoDosSurtos(acoes.ficha, surtos) : [])] }}
                onRolar={(forca) => acoes.onAtacar({
                  ...(surtos ? { surtos, d4DosSurtos: d4DosSurtos(acoes.ficha, surtos) } : {}), ...hab?.pedido,
                  alvos: Object.entries(alvos).map(([tokenId, n]) => ({ tokenId, disparos: n, ...(cego(tokenId) ? { pontoCego: true } : {}) })), armaInstanceId: golpe.armaInstanceId, ...(golpe.modo ? { modo: golpe.modo } : {}),
                  ...(aj.atributo ? { atributoId: aj.atributo } : {}), ...(aj.pericia ? { periciaId: aj.pericia } : {}), ajuste: aj.mod, ...(segunda ? { secundario: true } : {}), magista: arsenal.magista, ...(orbe ? { esferas: { efeitoId: orbe.efeitoId, gratis: false } } : {}),
                  ...(preparo ? { rajada: { escolha: preparo.escolha, carga: preparo.carga }, metal: metal && preparo.escolha === 2 } : {}), ...(golpe.materia ? { arsenal: golpe.materia } : {}),
                  ...(superficie ? { quique: { ponto: superficie.ponto, por: desvio!.por, metros: superficie.metros } } : {}), ...(giro ? { giro: true } : {}), ...(aj.chaves?.length ? { chaves: aj.chaves } : {}),
                }, forca)}>
                Atacar<Custo {...conta(bolso, orbe ? disparos : (escolhida.opcao.pa ?? 0) - (preparo?.carga === "pa" ? 1 : 0) - (surtos?.urgencia ?? 0) + (hab?.pa ?? 0))} mana={preparo ? escolhida.opcao.mana : undefined} />
              </BotaoDeRolar>
            </span>
          </div>
        </>
      )}
      {perto && !escolhida && (!acao || ehManobra(acao)) && (
        <div className="pzg">
          <span className="grp"><span>Manobras</span><Custo {...conta(bolso, 2)} /></span>
          <div className="mbs">
            {[...MANOBRAS, ...(podeEstrangular ? ["estrangular" as const] : [])].map((m) => (
              <button key={m} type="button" className="u tile" aria-pressed={acao === m} onClick={() => testar(acao === m ? null : m)} data-testid={`combate-manobra-${m}`}><IconeDaAcao acao={m} tam={20} />{PROVAS[m].nome}</button>
            ))}
          </div>
        </div>
      )}
      {!escolhida && !acao && (
        <div className="ls">
          {perto && !fintou && <Linha icone={<IconeDaAcao acao="fintar" tam={18} traco={1.7} />} nome="Fintar" sub="+1 no próximo ataque corpo a corpo" {...conta(bolso, 1)} onClick={() => testar("fintar")} />}
          {podeMirar && <Linha icone={<IconeDaAcao acao="mirar" tam={18} traco={1.7} />} nome="Mirar" sub={mira ? "Soma mais +1, até +2" : "+1 no próximo ataque à distância"} {...conta(bolso, 1)} onClick={() => testar("mirar")} />}
          <Linha icone={lucide(Dices)} nome="Usar Perícia" {...conta(bolso, 1)} onClick={() => testar("pericia")} />
        </div>
      )}
      {!escolhida && !acao && onVerRetrato && (
        <div className="ls">
          <Linha icone={lucide(CircleUserRound)} nome="Ver retrato" pa={null} onClick={() => { acoes.onFechar(); onVerRetrato(); }} />
        </div>
      )}
      {acao && acao !== "pericia" && !ehManobra(acao) && <AcaoEscolhida acao={acao} sub={acao === "fintar" ? "+1 no próximo ataque corpo a corpo" : acao === "mirar" ? "+1 no próximo ataque à distância" : undefined} bolso={bolso} />}
      {acao && <Teste key={acao} acao={acao} quem={quem} alvoId={alvoId} aj={aj} onAjuste={setAj} bolso={bolso} acoes={acoes} />}
    </Moldura>
    </>
  );
}

/** Do mesmo lado, ou em si: o que ajuda. */
export function CartaoDoAliado({ ancora, folga, alvoId, nome, metros, pv, bolso, acoes, quem, corpo, inicial, onEscolher }: {
  corpo: EstadoDoCorpo | null; ancora: { x: number; y: number }; folga: number; alvoId: string; nome: string; metros: number; pv: { atual: number; max: number } | null; bolso: Bolso; acoes: AcoesDoCartao;
  quem: Participante; inicial: string | null; onEscolher: (chave: string | null) => void;
}) {
  const ler = useLerNoCartao(acoes), quemId = quem.id, [ajuda, setAjuda] = useState<Ajuste | null>(null);
  const marcadores = corpo ? quedasDe(corpo).filter((q) => q.marcador && !q.fim) : [], eu = alvoId === quemId;
  // O Kit de Estabilização só serve em quem tem o marcador correndo.
  const opcoes = acoes.arsenal ? opcoesDeApoio(acoes.arsenal, metros).filter((x) => !x.estabiliza || marcadores.some((q) => !q.estavel && q.dim === x.estabiliza)) : [];
  const [uso, setUso] = useState(inicial);
  useEffect(() => setUso(inicial), [inicial]);
  const escolher = (chave: string | null) => { ler.fechar(); setUso(chave); onEscolher(chave); };
  // Escolhida antes de clicar na pessoa, qualquer magia serve.
  const o = opcoes.find((x) => x.chave === uso && x.magia) ?? (eu ? undefined : acoes.arsenal?.magias.find((x) => x.chave === uso && x.magia?.uso === "alvo"));
  const daMira = !!o && acoes.trazido?.chave === o.chave;
  const armas = eu && o?.magia?.slug === "energetica_revestimento" ? acoes.arsenal?.objetos : undefined;
  return (
    <Moldura ancora={ancora} folga={folga} abaixo tipo="apo" ler={ler} voltaAMirar={daMira} onFora={daMira ? () => {} : undefined} titulo={nome} sub={[eu ? "Em si" : distancia(metros), daMira && nivelNaMira(o, acoes), corpo && estaForaDeAcao(corpo) ? nomeDaQueda(corpo) : pv && `${pv.atual} de ${pv.max} PV`].filter(Boolean).join(" · ")} refazer={`${uso}${ajuda?.aberto}${ajuda?.lista}`}
      onVoltar={daMira ? undefined : o ? () => escolher(null) : undefined} onFechar={acoes.onFechar}
      {...(!o && ajuda ? usarPericia({ sub: eu ? nome : `Ajudar ${nome}`, pa: PROVAS.pericia.pa, arsenal: acoes.arsenal, aj: ajuda, onAjuste: setAjuda, bolso, sair: () => setAjuda(null) }) : {})}>
      {o ? (
        <>
          {!daMira && <div className="ats"><div className="atw on"><span className="u atk" onContextMenu={ler.abrir(o)}>
            <span className="ibx"><IconeDaOpcao o={o} tam={21} traco={1.6} /></span><span className="nm"><b>{o.nome}</b><small>{o.efeito ?? o.alcance}</small></span>
            <span className="pav"><Custo {...conta(bolso, o.magia && pagaReacao(o.magia) ? null : o.pa)} reacao={!!o.magia && pagaReacao(o.magia)} mana={o.mana} /></span></span></div></div>}
          <MagiaEscolhida key={o.chave} o={o} alvoId={alvoId} quemId={quemId} mesmoLado armas={armas} bolso={bolso} acoes={acoes} />
        </>
      ) : ajuda ? (
        <Teste acao="pericia" quem={quem} alvoId={eu ? null : alvoId} aj={ajuda} onAjuste={setAjuda} bolso={bolso} acoes={acoes} />
      ) : (
        <>
        {marcadores.map((q) => <div key={q.dim} className="cs3"><span>{q.dim === "mente" ? "Colapso mental" : "Colapso físico"}</span><Segmentos q={q} /></div>)}
        <div className="ls">
          {opcoes.map((x) => (
            <Linha key={x.chave} icone={<IconeDaOpcao o={x} tam={18} traco={1.7} />} nome={x.nome} sub={x.estabiliza ? "Para o Marcador de Colapso" : [x.efeito ?? x.alcance, marcadores.some((q) => (q.dim === "corpo" ? /PV/ : /\bPE\b/).test(x.efeito ?? "")) && "sai do Colapso"].filter(Boolean).join(", e ")} {...conta(bolso, x.pa)} mana={x.mana} tipo={ler.lendo(x) ? "lndo" : ""} onLer={ler.abrir(x)}
              onClick={() => (x.estabiliza ? acoes.onEstabilizar(x, alvoId) : x.magia ? escolher(x.chave) : acoes.onUsar(x, alvoId))} />
          ))}
          {metros <= 1 && <Socorro alvoId={alvoId} bolso={bolso} acoes={acoes} />}
          <Linha icone={lucide(Dices)} nome="Usar Perícia" sub={eu ? undefined : `Ajudar ${nome}`} {...conta(bolso, 1)} onClick={() => setAjuda(ajusteInicial("pericia"))} />
          <Linha icone={lucide(Hand)} nome="Interagir" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />
        </div>
        </>
      )}
    </Moldura>
  );
}
