"use client";

/** O menu do botão direito: abre ao lado do que foi clicado e diz o que dá para fazer ali. */

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowBigRightDash, ChevronDown, ChevronLeft, SlidersHorizontal, ArrowDownToLine, ArrowLeftRight, ArrowUpFromDot, ArrowUpFromLine, Ban, Crosshair, Dices, EyeOff, Flame, Footprints, Hand, HandGrab, MoveRight,
  RefreshCcw, ShieldHalf, Shuffle, Spline, Timer, X, type LucideIcon,
} from "lucide-react";
import { formatarMetros } from "../dominio/paredes";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { type Arsenal, type AtributoId, type Opcao, atalhosDaBarra, opcoesContra, opcoesDeApoio, opcoesEmSi } from "./arsenal";
import { IconeDaOpcao } from "./icones";
import { Passo, sinal } from "./FaixaDaTroca";
import { BotaoDeRolar } from "./mao";
import { DEFESAS_PREFERIDAS, type DefesaPreferida, type FormaDeMover, type OpcaoDeMover, type Participante, opcoesDeMover } from "./modelo";
import { Custo, Retrato, corDoLado, estiloVar } from "./pecas";
import { ajustesDoAtaque, repartir } from "./troca";
import type { PedidoDaTela } from "./useTroca";

const ICONE: Record<FormaDeMover, LucideIcon> = { andar: Footprints, correr: ArrowBigRightDash, manobrar: Spline, saltar: ArrowUpFromDot, esconder: EyeOff };
export const NOME_DA_FORMA: Record<FormaDeMover, string> = { andar: "Andar", correr: "Correr", manobrar: "Manobrar", saltar: "Saltar", esconder: "Esconder-se" };

export interface AcoesDoCartao {
  arsenal: Arsenal | null;
  /** Arma, magia ou item; com alvo, já marca o alvo. */
  onUsar: (o: Opcao, alvoId?: string) => void;
  onAtacar: (p: Omit<PedidoDaTela, "atacanteTokenId">, forca: number) => void;
  /** Só o narrador, nos PN. */
  onPreferir?: (d: DefesaPreferida) => void;
  /** Gasta PA em algo que a mesa resolve falando. */
  onGastar: (pa: number) => void;
  onRecarregar: () => void;
  onLevantar?: () => void;
  /** `direito`: foi o botão direito, fora do cartão, que o fechou. */ onFechar: (direito?: boolean) => void;
}

function Moldura({ ancora, folga, tipo, titulo, sub, abaixo, refazer = "", onVoltar, onFechar, children }: {
  /** Muda quando o cartão muda de altura: ele se ajeita de novo. */ refazer?: string;
   onVoltar?: () => void; ancora: { x: number; y: number }; folga: number; tipo: string; titulo: string; sub?: string; abaixo?: boolean; onFechar: (direito?: boolean) => void; children: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState<{ left: number; top: number; lado: "b" | "d" | "e"; seta: number } | null>(null);
  useLayoutEffect(() => {
    const caixa = el.current, palco = caixa?.offsetParent?.getBoundingClientRect();
    if (!caixa || !palco) return;
    const w = caixa.offsetWidth, h = caixa.offsetHeight, m = 12, piso = palco.height - 90; // a barra do turno fica livre
    const x = ancora.x - palco.left, y = ancora.y - palco.top;
    const prender = (v: number, max: number) => Math.max(m, Math.min(max, v));
    if (abaixo && y + folga + 9 + h <= piso) {
      const left = prender(x - w / 2, palco.width - w - m);
      setLugar({ lado: "b", left, top: y + folga + 9, seta: x - left - 8 });
      return;
    }
    const lado = x + folga + 9 + w <= palco.width - m ? "d" : "e";
    const top = prender(y - Math.min(70, h / 2), piso - h);
    setLugar({ lado, left: lado === "d" ? x + folga + 9 : Math.max(m, x - folga - 9 - w), top, seta: prender(y - top - 8, h - 28) });
  }, [ancora.x, ancora.y, folga, abaixo, refazer]);

  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const caixa = el.current;
    // `preventScroll`: o menu já está posicionado dentro da tela.
    caixa?.querySelector<HTMLElement>(".atk, .lg:not([disabled]), .tile:not([disabled])")?.focus({ preventScroll: true });
    const fora = (e: PointerEvent) => { if (!caixa?.contains(e.target as Node)) fechar.current(e.button === 2); };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar.current(); return; }
      const passo = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
      if (!passo || !caixa?.contains(document.activeElement)) return;
      e.preventDefault(); e.stopPropagation();
      const itens = [...caixa.querySelectorAll<HTMLElement>(".atk, .lg:not([disabled]), .tile:not([disabled])")];
      itens[(itens.indexOf(document.activeElement as HTMLElement) + passo + itens.length) % itens.length]?.focus();
    };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", tecla, true);
    return () => { document.removeEventListener("pointerdown", fora, true); document.removeEventListener("keydown", tecla, true); };
  }, []);

  const seta = lugar?.lado === "b" ? { left: lugar.seta } : { top: lugar?.seta };
  return (
    <div ref={el} className={`ctz ${lugar?.lado ?? "d"} ${tipo}`} role="dialog" aria-label={titulo} data-testid="combate-cartao"
      style={lugar ? { left: lugar.left, top: lugar.top } : { visibility: "hidden" }} onContextMenu={(e) => e.preventDefault()}>
      <span className="st" style={seta} /><span className="st i" style={seta} />
      <div className="cb">
        {onVoltar && <button type="button" className="u jf-mini vlt" aria-label="Voltar" onClick={onVoltar}><ChevronLeft size={16} strokeWidth={2} /></button>}
        <span><b>{titulo}</b>{sub && <small>{sub}</small>}</span>
        <button type="button" className="u jf-mini" aria-label="Fechar" onClick={() => onFechar()}><X size={15} strokeWidth={2} /></button>
      </div>
      {children}
    </div>
  );
}

function Linha({ icone, nome, sub, pa, mana, falta, tipo = "", desligada, onPassar, onClick }: {
  icone: ReactNode; nome: string; sub?: string | null; pa: number | null; mana?: number | null; falta?: boolean; tipo?: string; desligada?: boolean; onPassar?: () => void; onClick: () => void;
}) {
  return (
    <button type="button" className={`u lg um${tipo && ` ${tipo}`}`} disabled={desligada} onPointerEnter={onPassar} onFocus={onPassar} onClick={onClick}>
      {icone}<span><b>{nome}</b>{sub && <small>{sub}</small>}</span><Custo pa={pa} mana={mana} falta={falta} />
    </button>
  );
}
const lucide = (Icone: LucideIcon) => <Icone size={18} strokeWidth={1.7} aria-hidden="true" />;

/** O que cada cartão sabe sobre o PA de quem age. Na trégua ninguém gasta. */
interface Bolso { saldo: number; livre: boolean }
const conta = ({ saldo, livre }: Bolso, pa: number | null) => ({ pa: livre && pa !== null ? 0 : pa, falta: !livre && pa !== null && pa > saldo });

function Levantar({ bolso, acoes }: { bolso: Bolso; acoes: AcoesDoCartao }) {
  return acoes.onLevantar ? <Linha icone={lucide(ArrowUpFromLine)} nome="Levantar" sub="Você está Caído" {...conta(bolso, 1)} tipo="ja" onClick={acoes.onLevantar} /> : null;
}

export function CartaoDoChao({ ancora, p, metros, bolso, semCaminho, acoes, onPrever, onMover }: {
  ancora: { x: number; y: number }; p: Participante; metros: number; bolso: Bolso; semCaminho: boolean; acoes: AcoesDoCartao;
  onPrever: (f: FormaDeMover) => void; onMover: (o: OpcaoDeMover) => void;
}) {
  return (
    <Moldura ancora={ancora} folga={26} tipo="vc ch" titulo={semCaminho ? "Sem caminho livre" : formatarMetros(metros)} onFechar={acoes.onFechar}>
      <div className="ls">
        <Levantar bolso={bolso} acoes={acoes} />
        {opcoesDeMover(p, metros).map((o) => (
          <Linha key={o.forma} icone={lucide(ICONE[o.forma])} nome={o.nome} sub={o.sub} {...conta(bolso, o.pa)}
            desligada={semCaminho || o.longe} onPassar={() => onPrever(o.forma)} onClick={() => onMover(o)} />
        ))}
        {acoes.arsenal?.magias.filter((m) => m.pessoal && m.tipo === "Movimento").map((o) => (
          <Linha key={o.chave} icone={<IconeDaOpcao o={o} tam={18} traco={1.7} />} nome={o.nome} {...conta(bolso, o.pa)} mana={o.mana} onClick={() => acoes.onUsar(o)} />
        ))}
        <Linha icone={lucide(Hand)} nome="Interagir" sub="Com algo que está aqui" {...conta(bolso, 1)} tipo="sp" onClick={() => acoes.onGastar(1)} />
      </div>
    </Moldura>
  );
}

function Ladrilho({ icone, nome, custo, onClick }: { icone: ReactNode; nome: string; custo?: ReactNode; onClick: () => void }) {
  return <button type="button" className="u tile" onClick={onClick}>{icone}<span className="nq">{nome}</span>{custo}</button>;
}
const pequeno = (Icone: LucideIcon) => <Icone size={19} strokeWidth={1.6} aria-hidden="true" />;

export function CartaoDoPersonagem({ ancora, folga, p, bolso, acoes, onArmar }: {
  ancora: { x: number; y: number }; folga: number; p: Participante; bolso: Bolso; acoes: AcoesDoCartao; onArmar: (f: FormaDeMover) => void;
}) {
  const um = () => acoes.onGastar(1);
  return (
    <Moldura ancora={ancora} folga={folga} abaixo tipo="vc" titulo={p.nome} onFechar={acoes.onFechar}>
      {acoes.onPreferir && (
        <>
          <span className="mh sgh">Defesa automática</span>
          <div className="seg" role="group" aria-label="Defesa automática">
            {DEFESAS_PREFERIDAS.filter((d) => d === "esquivar" || d === "escolho" || d === p.defesaPreferida || !acoes.arsenal || acoes.arsenal.defesas.includes(d)).map((d) => <button key={d} type="button" className="u" aria-pressed={p.defesaPreferida === d} onClick={() => acoes.onPreferir!(d)} data-testid={`combate-preferida-${d}`}>{NOME_DA_PREFERIDA[d]}</button>)}
          </div>
        </>
      )}
      {acoes.onLevantar && <div className="ls" style={{ marginBottom: 0 }}><Levantar bolso={bolso} acoes={acoes} /></div>}
      <div className="pzg">
        <span className="grp"><span>Movimento</span><Custo {...conta(bolso, 1 + (p.mov?.vezes ?? 0))} /></span>
        <div className="mbs t3">
          {(Object.keys(ICONE) as FormaDeMover[]).map((f) => <Ladrilho key={f} icone={pequeno(ICONE[f])} nome={NOME_DA_FORMA[f]} onClick={() => onArmar(f)} />)}
        </div>
      </div>
      <div className="pzg">
        <span className="grp"><span>Preparo</span><Custo {...conta(bolso, 1)} /></span>
        <div className="mbs t3">
          <Ladrilho icone={pequeno(ShieldHalf)} nome="Postura defensiva" onClick={um} />
          <Ladrilho icone={pequeno(Flame)} nome="Postura ofensiva" onClick={um} />
          <Ladrilho icone={pequeno(Hand)} nome="Interagir" onClick={um} />
          <Ladrilho icone={pequeno(RefreshCcw)} nome="Recarregar" onClick={acoes.onRecarregar} />
          <Ladrilho icone={pequeno(ArrowLeftRight)} nome="Sacar ou trocar" onClick={um} />
          {acoes.arsenal && opcoesEmSi(acoes.arsenal).map((o) => (
            <Ladrilho key={o.chave} icone={<IconeDaOpcao o={o} tam={19} traco={1.6} />} nome={o.nome} onClick={() => acoes.onUsar(o)}
              custo={o.pa === 1 && !o.mana ? undefined : <Custo {...conta(bolso, o.pa)} mana={o.mana} />} />
          ))}
          <Ladrilho icone={pequeno(Dices)} nome="Usar Perícia" onClick={um} />
          <Ladrilho icone={pequeno(Timer)} nome="Preparar turno" onClick={um} />
        </div>
      </div>
    </Moldura>
  );
}

const NOME_DA_PREFERIDA: Record<DefesaPreferida, string> = { esquivar: "Esquivar", bloquear: "Bloquear", aparar: "Aparar", escolho: "Eu escolho" };

const distancia = (metros: number | null) => (metros === null ? undefined : metros <= 1 ? "Ao seu lado" : formatarMetros(metros));

/** Quem está ao lado do alvo e também pode levar um disparo da Rajada. */
export interface Vizinho { token: TokenApresentacao; metros: number }
interface Ajuste { atributo?: AtributoId; pericia?: string; mod: number; aberto: boolean; lista: boolean }
const SEM_AJUSTE: Ajuste = { mod: 0, aberto: false, lista: false };

/** Do outro lado: com o que atacar, da arma que alcança para a que não alcança. */
export function CartaoDoAlvo({ ancora, folga, alvoId, nome, token, metros, bolso, acoes, quem, vizinhos, inicial, onEscolher }: {
  ancora: { x: number; y: number }; folga: number; alvoId: string; nome: string; token: TokenApresentacao; metros: number; bolso: Bolso; acoes: AcoesDoCartao;
  quem: Participante; vizinhos: Vizinho[];
  /** Veio do atalho: a arma já entra escolhida. */ inicial: string | null;
  /** A barra acende a arma escolhida aqui. */ onEscolher: (chave: string | null) => void;
}) {
  const perto = metros <= 1, { arsenal } = acoes;
  const atalhos = arsenal ? atalhosDaBarra(arsenal) : [];
  const opcoes = arsenal ? opcoesContra(arsenal, metros) : [];
  const [uso, setUso] = useState<string | null>(inicial);
  const [raj, setRaj] = useState<Record<string, number> | null>(null);
  const [aj, setAj] = useState<Ajuste>(SEM_AJUSTE);
  useEffect(() => { setUso(inicial); setRaj(null); setAj(SEM_AJUSTE); }, [inicial]);
  const escolher = (chave: string | null) => { setUso(chave); setRaj(null); setAj(SEM_AJUSTE); onEscolher(chave); };
  const escolhida = opcoes.find((x) => x.opcao.chave === uso && x.opcao.golpe) ?? null, golpe = escolhida?.opcao.golpe;

  // ── A conta do ataque escolhido ───────────────────────────────────
  const alvos = raj ?? { [alvoId]: 1 }, disparos = Object.values(alvos).reduce((x, n) => x + n, 0);
  const metrosDe = (id: string) => (id === alvoId ? metros : vizinhos.find((v) => v.token.id === id)?.metros ?? metros);
  const longe = Math.max(...Object.keys(alvos).map(metrosDe));
  const atributo = arsenal?.atributos.find((x) => x.id === (aj.atributo ?? golpe?.atributo)), pericia = arsenal?.pericias.find((x) => x.id === (aj.pericia ?? golpe?.pericia));
  const efeito = golpe?.rajada(disparos, longe);
  const parcelas = golpe ? [
    ...(atributo ? [{ nome: atributo.nome, valor: atributo.valor }] : []), ...(pericia ? [{ nome: pericia.nome, valor: pericia.valor }] : []),
    ...ajustesDoAtaque({ corpoACorpo: golpe.corpoACorpo, correu: quem.correu, distancia: Math.min(0, ...Object.keys(alvos).map((id) => golpe.distancia(metrosDe(id)))), rajada: efeito?.penalidade ?? 0, ajuste: aj.mod }),
  ] : [];
  const semMunicao = !!golpe && !!escolhida!.opcao.municao && golpe.disparosMax < 1;

  // Com mais de seis, a lista se divide; escolhida uma, fica só ela.
  const grupos: { nome: string; itens: typeof opcoes }[] = escolhida ? [{ nome: "", itens: [escolhida] }] : opcoes.length <= 6 ? [{ nome: "", itens: opcoes }] : [
    { nome: "Armas", itens: opcoes.filter((x) => !x.fora && x.opcao.categoria !== "conjurar") }, { nome: "Magias", itens: opcoes.filter((x) => !x.fora && x.opcao.categoria === "conjurar") },
    { nome: "Fora do alcance", itens: opcoes.filter((x) => x.fora) },
  ].filter((g) => g.itens.length > 0);

  const rajada = () => {
    if (!golpe?.temRajada || !escolhida) return null;
    const X = golpe.disparosMax, { municao } = escolhida.opcao, varios = Object.keys(alvos).length > 1, livres = vizinhos.filter((v) => !(v.token.id in alvos) && escolhida.opcao.cabeA(v.metros));
    const poe = (id: string, n: number) => setRaj((r) => r && repartir(r, id, id === alvoId ? Math.max(1, n) : n, X));
    const passo = (id: string) => <Passo valor={alvos[id]} rotulo="disparos" onMudar={(d) => poe(id, alvos[id] + d)} />;
    const rosto = (t: TokenApresentacao) => <span className="ps"><Retrato token={t} lado={t.lado === "pj" ? "pj" : "pn"} /></span>;
    const cor = (t: TokenApresentacao) => estiloVar({ "--k": corDoLado(t.lado) });
    return (
      <div className="rjv">
        <div className="rjt">
          <button type="button" className="u rjb" aria-pressed={!!raj} disabled={X < 2} onClick={() => setRaj(raj ? null : { [alvoId]: X })} data-testid="combate-rajada"><span className="swv" aria-pressed={!!raj}><i /></span>Rajada</button>
          {!raj && <small>{X < 2 ? "munição para 1 disparo" : `até ${X} disparos`}</small>}
          {raj && !varios && <>{passo(alvoId)}<small>disparos</small></>}
        </div>
        {raj && varios && [token, ...vizinhos.map((v) => v.token)].filter((t) => t.id in alvos).map((t) => <div key={t.id} className="rjl" style={cor(t)}>{rosto(t)}<b>{t.nome}</b>{passo(t.id)}</div>)}
        {raj && !varios && livres.length > 0 && (
          <div className="rjd"><small>Dividir com</small>
            {livres.map((v) => <button key={v.token.id} type="button" className="u" style={cor(v.token)} onClick={() => poe(v.token.id, 1)}>{rosto(v.token)}{v.token.nome}</button>)}
          </div>
        )}
        {raj && (
          <div className="rjn">
            <span className={efeito?.penalidade ? "am" : "ok"}>{efeito?.penalidade ? `${sinal(efeito.penalidade)} no teste` : efeito?.dispensa ?? ""}</span>
            {municao && <span>Munição {municao.atual} → {Math.max(0, municao.atual - disparos * golpe.municaoPorDisparo)}</span>}
          </div>
        )}
      </div>
    );
  };

  return (
    <Moldura ancora={ancora} folga={folga} tipo="of lx" titulo={nome} sub={distancia(metros)} refazer={`${uso}${!!raj}${Object.keys(alvos).length}${aj.aberto}${aj.lista}`}
      onVoltar={escolhida ? () => escolher(null) : undefined} onFechar={acoes.onFechar}>
      {opcoes.length > 0 && (
        <div className={!escolhida && opcoes.length > 7 ? "ats rol" : "ats"}>
          {grupos.flatMap((g) => [
            g.nome && <span key={g.nome} className="mh">{g.nome}</span>, ...g.itens.map(({ opcao: o, fora }) => {
            const tecla = atalhos.indexOf(o) + 1, on = escolhida?.opcao === o, vazia = !!o.golpe && !!o.municao && o.golpe.disparosMax < 1;
            const dano = on && golpe ? golpe.dano(alvos[alvoId], metros, disparos) : o.dano;
            const teste = on && golpe && pericia ? `${pericia.nome} ${sinal((atributo?.valor ?? 0) + pericia.valor)}` : o.teste ?? o.alcance;
            return (
              <div key={o.chave} className={`atw${on ? " on" : ""}${fora ? " lg0" : ""}`}>
                <button type="button" className="u atk" aria-pressed={o.golpe ? on : undefined} data-testid={`combate-opcao-${o.chave}`}
                  onClick={() => (o.golpe ? escolher(on ? null : o.chave) : acoes.onUsar(o, alvoId))}>
                  <span className="ibx"><IconeDaOpcao o={o} tam={21} tamArma={22} traco={1.6} />{tecla > 0 && <kbd>{tecla}</kbd>}</span>
                  <span className="nm"><b>{o.nome}</b>{fora ? <small className="am">Fora do alcance</small> : vazia ? <small className="am">Sem munição</small>
                    : <small>{[teste, o.municao && `${o.municao.atual}/${o.municao.max}`].filter(Boolean).join(" · ")}</small>}</span>
                  {dano && <span className="dnv"><b>{dano}</b>dano</span>}
                  <span className="pav"><Custo {...conta(bolso, o.pa)} mana={o.mana} /></span>
                </button>
                {on && rajada()}
              </div>
            );
          })])}
        </div>
      )}
      {escolhida && golpe && arsenal && (
        <>
          {aj.aberto && (
            <div className="ajs">
              <div className="seg" role="group" aria-label="Atributo">
                {arsenal.atributos.map((x) => <button key={x.id} type="button" className="u" aria-pressed={x.id === atributo?.id} onClick={() => setAj((v) => ({ ...v, atributo: x.id }))}>{x.nome} <b>{x.valor}</b></button>)}
              </div>
              <button type="button" className="u ajp" aria-expanded={aj.lista} onClick={() => setAj((v) => ({ ...v, lista: !v.lista }))}>
                <span>Perícia</span><b>{pericia?.nome ?? "Escolher"}</b><em>{pericia?.valor}</em><ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />
              </button>
              {aj.lista && (
                <div className="pgr">
                  {arsenal.pericias.map((x) => <button key={x.id} type="button" className={x.valor ? "u" : "u z"} aria-pressed={x.id === pericia?.id} onClick={() => setAj((v) => ({ ...v, pericia: x.id, lista: false }))}>{x.nome}<b>{x.valor}</b></button>)}
                </div>
              )}
              <div className="ajm"><span>Modificador</span><Passo tam={14} valor={aj.mod ? sinal(aj.mod) : "0"} rotulo="modificador" onMudar={(d) => setAj((v) => ({ ...v, mod: Math.max(-20, Math.min(20, v.mod + d)) }))} /></div>
            </div>
          )}
          <div className="pf">
            <span className="fm"><span> <b>1d10</b></span>{parcelas.map((x, i) => <span key={i}>{x.nome} <b>{sinal(x.valor)}</b></span>)}</span>
            <span className="pfb">
              <BotaoDeRolar className="u prim" disabled={semMunicao} data-testid="combate-atacar"
                mao={{ tokenId: quem.id, dados: [{ lados: 10, cor: quem.lado === "pj" ? "#00d4ff" : "#ff6b7d" }, ...(arsenal.magista ? [{ lados: 10, cor: "#ff8a1f", brasa: true as const }] : [])] }}
                onRolar={(forca) => acoes.onAtacar({
                  alvos: Object.entries(alvos).map(([tokenId, n]) => ({ tokenId, disparos: n })), armaInstanceId: golpe.armaInstanceId,
                  ...(aj.atributo ? { atributoId: aj.atributo } : {}), ...(aj.pericia ? { periciaId: aj.pericia } : {}), ajuste: aj.mod, magista: arsenal.magista,
                }, forca)}>
                Atacar<Custo {...conta(bolso, escolhida.opcao.pa)} />
              </BotaoDeRolar>
              <button type="button" className="u ajb" aria-label="Ajustar rolagem" aria-expanded={aj.aberto} onClick={() => setAj((v) => ({ ...v, aberto: !v.aberto, lista: false }))} data-testid="combate-ajustar"><SlidersHorizontal size={20} strokeWidth={1.8} /></button>
            </span>
          </div>
        </>
      )}
      {perto && !escolhida && (
        <div className="pzg">
          <span className="grp"><span>Manobras</span><Custo {...conta(bolso, 2)} /></span>
          <div className="mbs">
            {([["Agarrar", HandGrab], ["Derrubar", ArrowDownToLine], ["Desarmar", Ban], ["Empurrar", MoveRight]] as const).map(([n, Icone]) => (
              <button key={n} type="button" className="u tile" onClick={() => acoes.onGastar(2)}><Icone size={20} strokeWidth={1.6} aria-hidden="true" />{n}</button>
            ))}
          </div>
        </div>
      )}
      {!escolhida && (
        <div className="ls">
          {perto ? <Linha icone={lucide(Shuffle)} nome="Fintar" sub="+1 no próximo ataque corpo a corpo" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />
            : <Linha icone={lucide(Crosshair)} nome="Mirar" sub="+1 no próximo ataque à distância" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />}
          <Linha icone={lucide(Dices)} nome="Usar Perícia" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />
        </div>
      )}
    </Moldura>
  );
}

/** Do mesmo lado: o que ajuda. */
export function CartaoDoAliado({ ancora, folga, alvoId, nome, metros, pv, bolso, acoes }: {
  ancora: { x: number; y: number }; folga: number; alvoId: string; nome: string; metros: number; pv: { atual: number; max: number } | null; bolso: Bolso; acoes: AcoesDoCartao;
}) {
  return (
    <Moldura ancora={ancora} folga={folga} abaixo tipo="apo" titulo={nome} sub={[distancia(metros), pv && `${pv.atual} de ${pv.max} PV`].filter(Boolean).join(" · ")} onFechar={acoes.onFechar}>
      <div className="ls">
        {acoes.arsenal && opcoesDeApoio(acoes.arsenal, metros).map((o) => (
          <Linha key={o.chave} icone={<IconeDaOpcao o={o} tam={18} traco={1.7} />} nome={o.nome} sub={o.efeito ?? o.alcance} {...conta(bolso, o.pa)} mana={o.mana} onClick={() => acoes.onUsar(o, alvoId)} />
        ))}
        <Linha icone={lucide(Dices)} nome="Usar Perícia" sub={`Ajudar ${nome}`} {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />
        <Linha icone={lucide(Hand)} nome="Interagir" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />
      </div>
    </Moldura>
  );
}
