"use client";

/** O menu do botão direito: abre ao lado do que foi clicado e diz o que dá para fazer ali. */

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowBigRightDash, ArrowDownToLine, ArrowLeftRight, ArrowUpFromDot, ArrowUpFromLine, Ban, Crosshair, Dices, EyeOff, Flame, Footprints, Hand, HandGrab, MoveRight,
  RefreshCcw, ShieldHalf, Shuffle, Spline, Timer, X, type LucideIcon,
} from "lucide-react";
import { formatarMetros } from "../dominio/paredes";
import { type Arsenal, type Opcao, atalhosDaBarra, opcoesContra, opcoesDeApoio, opcoesEmSi } from "./arsenal";
import { IconeDaOpcao } from "./icones";
import { type FormaDeMover, type OpcaoDeMover, type Participante, opcoesDeMover } from "./modelo";
import { Custo } from "./pecas";

const ICONE: Record<FormaDeMover, LucideIcon> = { andar: Footprints, correr: ArrowBigRightDash, manobrar: Spline, saltar: ArrowUpFromDot, esconder: EyeOff };
export const NOME_DA_FORMA: Record<FormaDeMover, string> = { andar: "Andar", correr: "Correr", manobrar: "Manobrar", saltar: "Saltar", esconder: "Esconder-se" };

export interface AcoesDoCartao {
  arsenal: Arsenal | null;
  /** Arma, magia ou item; com alvo, já marca o alvo. */
  onUsar: (o: Opcao, alvoId?: string) => void;
  /** Gasta PA em algo que a mesa resolve falando. */
  onGastar: (pa: number) => void;
  onRecarregar: () => void;
  onLevantar?: () => void;
  /** `direito`: foi o botão direito, fora do cartão, que o fechou. */ onFechar: (direito?: boolean) => void;
}

function Moldura({ ancora, folga, tipo, titulo, sub, abaixo, onFechar, children }: {
  ancora: { x: number; y: number }; folga: number; tipo: string; titulo: string; sub?: string; abaixo?: boolean; onFechar: (direito?: boolean) => void; children: ReactNode;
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
  }, [ancora.x, ancora.y, folga, abaixo]);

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

const distancia = (metros: number | null) => (metros === null ? undefined : metros <= 1 ? "Ao seu lado" : formatarMetros(metros));

/** Do outro lado: com o que atacar, da arma que alcança para a que não alcança. */
export function CartaoDoAlvo({ ancora, folga, alvoId, nome, metros, bolso, acoes }: {
  ancora: { x: number; y: number }; folga: number; alvoId: string; nome: string; metros: number; bolso: Bolso; acoes: AcoesDoCartao;
}) {
  const perto = metros <= 1;
  const atalhos = acoes.arsenal ? atalhosDaBarra(acoes.arsenal) : [];
  const opcoes = acoes.arsenal ? opcoesContra(acoes.arsenal, metros) : [];
  return (
    <Moldura ancora={ancora} folga={folga} tipo="of lx" titulo={nome} sub={distancia(metros)} onFechar={acoes.onFechar}>
      {opcoes.length > 0 && (
        <div className={opcoes.length > 9 ? "ats rol" : "ats"}>
          {opcoes.map(({ opcao: o, fora }) => {
            const tecla = atalhos.indexOf(o) + 1;
            return (
              <div key={o.chave} className={fora ? "atw lg0" : "atw"}>
                <button type="button" className="u atk" onClick={() => acoes.onUsar(o, alvoId)} data-testid={`combate-opcao-${o.chave}`}>
                  <span className="ibx"><IconeDaOpcao o={o} tam={21} tamArma={22} traco={1.6} />{tecla > 0 && <kbd>{tecla}</kbd>}</span>
                  <span className="nm"><b>{o.nome}</b>{fora ? <small className="am">Fora do alcance</small>
                    : <small>{[o.teste ?? o.alcance, o.municao && `${o.municao.atual}/${o.municao.max}`].filter(Boolean).join(" · ")}</small>}</span>
                  {o.dano && <span className="dnv"><b>{o.dano}</b>dano</span>}
                  <span className="pav"><Custo {...conta(bolso, o.pa)} mana={o.mana} /></span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {perto && (
        <div className="pzg">
          <span className="grp"><span>Manobras</span><Custo {...conta(bolso, 2)} /></span>
          <div className="mbs">
            {([["Agarrar", HandGrab], ["Derrubar", ArrowDownToLine], ["Desarmar", Ban], ["Empurrar", MoveRight]] as const).map(([n, Icone]) => (
              <button key={n} type="button" className="u tile" onClick={() => acoes.onGastar(2)}><Icone size={20} strokeWidth={1.6} aria-hidden="true" />{n}</button>
            ))}
          </div>
        </div>
      )}
      <div className="ls">
        {perto ? <Linha icone={lucide(Shuffle)} nome="Fintar" sub="+1 no próximo ataque corpo a corpo" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />
          : <Linha icone={lucide(Crosshair)} nome="Mirar" sub="+1 no próximo ataque à distância" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />}
        <Linha icone={lucide(Dices)} nome="Usar Perícia" {...conta(bolso, 1)} onClick={() => acoes.onGastar(1)} />
      </div>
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
