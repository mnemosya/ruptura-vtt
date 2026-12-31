"use client";

/** O que o narrador vê: a lista de modelos, a janela do desafio e o cartão da Contramedida. */

import { useMemo, useState, type ReactNode } from "react";
import {
  Ban, ChartPie, Check, ChevronLeft, ChevronRight, Cpu, Dices, DoorOpen, Eye, EyeOff, FingerprintPattern, List, Lock, LockKeyhole, LockOpen,
  Pencil, RefreshCw, RotateCcw, ShieldAlert, Siren, SlidersHorizontal, Trash2, Undo2, Wrench, type LucideIcon,
} from "lucide-react";
import {
  CONTRAMEDIDAS, type Contramedida, DADOS_DO_CODIGO, type DesafioAcesso, desafioDoModelo, type DesafioGravado, DO_ZERO, geometriaDoCaminho,
  type LeituraFeita, MODELOS_DE_PORTA, type ModeloDeDesafio, nomeDaLeitura, nomeDoCodigo, POSICOES_MAX, POSICOES_MIN, rolarCodigo, rolarPosicao, TOLERANCIA_MAX,
} from "../../dominio/desafioAcesso";
import type { EstadoPorta } from "../../dominio/paredes";
import { Linha } from "../../combate/Cartao";
import { CartaoNoPalco } from "../CartaoNoPalco";
import { Botao, Hexagono, IconeHex, JanelaDesafio, Leituras, Meta, Passo } from "./pecas";
import { NomesDosDados } from "./JanelaAcessar";

type Ponto = { x: number; y: number };
/** `desfazivel`: a mudança entra na pilha do Desfazer. */
export type GravarDesafio = (p: Partial<DesafioGravado> | null, op?: { estado?: EstadoPorta; desfazivel?: boolean }) => void;

const ordinal = (i: number) => `${i + 1}ª posição`;
const ICONE: Record<Contramedida, LucideIcon> = {
  emperrar: Wrench, bloquear: Ban, alarme: Siren, alterar: RefreshCw, sinais: FingerprintPattern, outra: ShieldAlert,
};
const ESCOLHAS: Contramedida[] = ["emperrar", "bloquear", "alarme", "alterar", "sinais"];
const Quieto = ({ icone: Icone, traco = 2, destaque, children, ...p }: { icone?: LucideIcon; traco?: number; destaque?: boolean; children: ReactNode; onClick: () => void; style?: React.CSSProperties; "data-testid"?: string }) => (
  <Botao className={`botao ${destaque ? "" : "botao--neutro "}botao--ghost botao--p`} {...p}>{Icone && <Icone size={14} strokeWidth={traco} aria-hidden />}{children}</Botao>
);

/** Recomeça as tentativas: o Código ou os dados mudaram. */
const RECOMECO = { leituras: [], acoes: {}, reveladas: [], riscos: [], marcadorId: null, superado: false } satisfies Partial<DesafioGravado>;
/** Alterar o Código: combinação nova e Tolerância cheia. */
export const codigoAlterado = (d: DesafioAcesso): Partial<DesafioGravado> => ({ ...RECOMECO, codigo: rolarCodigo(d.dados), tolerancia: d.toleranciaMax });
export const toleranciaReposta = (d: DesafioAcesso): Partial<DesafioGravado> => ({ tolerancia: d.toleranciaMax, acoes: {}, marcadorId: null });

export function ListaDeModelos({ desafio, porta, temDesfazer, onEscolher, onVoltar, onTirar, onDesfazer, onFechar, noPonto }: {
  /** Nome do Ponto de Interesse, quando o desafio não é de uma porta. */ noPonto?: string;
  desafio: DesafioAcesso | null; porta: Ponto | null; temDesfazer: boolean;
  onEscolher: (g: DesafioGravado, doZero: boolean) => void; onVoltar: () => void; onTirar: () => void; onDesfazer: () => void; onFechar: () => void;
}) {
  const linha = (m: ModeloDeDesafio) => (
    <Botao key={m.nome} className={`md ${desafio?.narrador?.modelo === m.nome ? "at" : ""}`} onClick={() => onEscolher(desafioDoModelo(m), false)}>
      <IconeHex icone={m.mecanica ? LockKeyhole : Cpu} />
      <span><b>{m.nome}</b><small>{m.mecanica ? "Mecânica" : "Digital"} · {nomeDaLeitura(m.leitura)}</small></span>
      <span className="q">{nomeDoCodigo(m.dados)}<i aria-label={`Tolerância ${m.tolerancia}`}>{Array.from({ length: m.tolerancia }, (_, i) => <s key={i} />)}</i></span>
    </Botao>
  );
  return (
    <JanelaDesafio titulo="Desafio de Acesso" largura={440} classe="nar" porta={porta} onFechar={onFechar} testId="desafio-modelos">
      <div className="mds">
        {MODELOS_DE_PORTA.map(linha)}
        <Botao className="md" onClick={() => onEscolher(desafioDoModelo(DO_ZERO), true)}>
          <IconeHex icone={Pencil} tamanho={17} /><span><b>Do zero</b></span><ChevronRight size={18} strokeWidth={2} aria-hidden />
        </Botao>
      </div>
      {(desafio || temDesfazer) && (
        <div className="rod">
          {desafio ? <><Quieto onClick={onVoltar}>Voltar</Quieto><Quieto icone={Trash2} onClick={onTirar} data-testid="desafio-tirar">{noPonto ? "Tirar a proteção" : "Tirar da porta"}</Quieto></>
            : <Quieto icone={Undo2} onClick={onDesfazer}>Desfazer</Quieto>}
        </div>
      )}
    </JanelaDesafio>
  );
}

/** O que fazer com a Contramedida disparada, dentro da janela. */
function AcoesDaContramedida({ desafio: d, temMarcador, onGravar, onMarcador }: {
  desafio: DesafioAcesso; temMarcador: boolean; onGravar: GravarDesafio; onMarcador: () => void;
}) {
  const c = d.narrador?.contramedida ?? "outra";
  const repor = () => onGravar(toleranciaReposta(d), { desfazivel: true });
  return (
    <>
      {c === "alarme" && (temMarcador
        ? <div className="feito"><Check size={17} strokeWidth={2.6} aria-hidden />Marcador de Pressão criado</div>
        : <Botao className="botao botao--solid botao--largo" onClick={onMarcador}><ChartPie size={17} strokeWidth={2.2} aria-hidden />Criar Marcador de Pressão</Botao>)}
      {c === "alterar" && <Botao className="botao botao--solid botao--largo" onClick={() => onGravar(codigoAlterado(d), { desfazivel: true })}><RefreshCw size={17} strokeWidth={2.2} aria-hidden />Alterar o Código</Botao>}
      {d.presa ? <Botao className={c === "alarme" && !temMarcador ? "botao botao--neutro botao--largo" : "botao botao--solid botao--largo"} onClick={repor}><RotateCcw size={17} strokeWidth={2.2} aria-hidden />Repor Tolerância</Botao>
        : c !== "alterar" && <Botao className="botao botao--neutro botao--largo" onClick={repor}><RotateCcw size={14} strokeWidth={2} aria-hidden />Repor Tolerância</Botao>}
    </>
  );
}

export function CartaoContramedida({ desafio, porta, temMarcador, onGravar, onMarcador, onVer, onFechar }: {
  desafio: DesafioAcesso; porta: Ponto; temMarcador: boolean; onGravar: GravarDesafio; onMarcador: () => void; onVer: () => void; onFechar: () => void;
}) {
  const c = desafio.narrador?.contramedida ?? "outra";
  const icone = (Icone: LucideIcon) => <Icone size={18} strokeWidth={1.7} aria-hidden="true" />;
  // Avisa sozinho: um clique no mapa não leva o aviso embora.
  return (
    <CartaoNoPalco ancora={porta} folga={37} tipo="of" titulo="Contramedida" refazer={`${temMarcador}`} onFora={() => {}} onFechar={() => onFechar()} testId="desafio-contramedida">
      <p className="ctm">{desafio.contramedida}</p>
      <div className="ls">
        {c === "alarme" && <Linha icone={icone(ChartPie)} nome={temMarcador ? "Marcador de Pressão criado" : "Criar Marcador de Pressão"} desligada={temMarcador} fim={temMarcador ? <Check size={16} strokeWidth={2.2} aria-hidden="true" /> : null} onClick={onMarcador} />}
        {c === "alterar" && <Linha icone={icone(RefreshCw)} nome="Alterar o Código" onClick={() => onGravar(codigoAlterado(desafio), { desfazivel: true })} />}
        {(desafio.presa || c !== "alterar") && <Linha icone={icone(RotateCcw)} nome="Repor Tolerância" onClick={() => onGravar(toleranciaReposta(desafio), { desfazivel: true })} />}
        <Linha icone={icone(List)} nome="Ver tentativas" onClick={onVer} />
      </div>
    </CartaoNoPalco>
  );
}

export function JanelaNarrador({ desafio: d, estado, porta, temMarcador, temDesfazer, comecaAjustando, onGravar, onMarcador, onDesfazer, onPronto, onTrocarModelo, onTirar, onAbrir, onFechar, noPonto }: {
  /** Tira o desafio daqui; o Desfazer traz de volta. */ onTirar: () => void;
  /** Nome do Ponto de Interesse, quando o desafio não é de uma porta. */ noPonto?: string;
  desafio: DesafioAcesso; estado: EstadoPorta; porta: Ponto | null;
  temMarcador: boolean; temDesfazer: boolean; comecaAjustando?: boolean;
  onGravar: GravarDesafio; onMarcador: () => void; onDesfazer: () => void;
  /** Fim do Ajustar: o que foi mudado fica. */
  onPronto: () => void;
  onTrocarModelo: () => void; onAbrir: () => void; onFechar: () => void;
}) {
  const n = d.narrador!, conf = d.leitura === "confirmacao", posicoes = d.dados.length;
  const [ajusta, setAjusta] = useState(!!comecaAjustando);
  const [dica, setDica] = useState<string | null>(null);
  const [sobre, setSobre] = useState<LeituraFeita | null>(null);
  const [aoAbrir] = useState(d.leituras.length);
  const g = useMemo(() => geometriaDoCaminho(d.dados, ajusta), [d.dados, ajusta]);

  const livre = estado === "aberta" || estado === "fechada", zerou = d.tolerancia === 0 && !livre;
  const ultima = d.leituras[d.leituras.length - 1];
  const foco = sobre ?? (!livre && !ajusta ? ultima : null);
  const pulso = !ajusta && d.leituras.length > aoAbrir ? `n${d.leituras.length % 2}` : "";
  const acao = ultima ? d.acoes[ultima.op.id] : undefined;

  /** Mexer nos dados ou no Código recomeça as tentativas; o Desfazer traz de volta. */
  const regra = (p: Partial<DesafioGravado>) => onGravar({
    ...RECOMECO, codigo: rolarCodigo(p.dados ?? d.dados), ...p,
    tolerancia: d.leituras.length ? d.toleranciaMax : Math.min(d.toleranciaMax, d.tolerancia || d.toleranciaMax),
  }, { desfazivel: d.leituras.length > 0 });
  const mudarDado = (i: number, passo: number) => {
    const novo = DADOS_DO_CODIGO[DADOS_DO_CODIGO.indexOf(d.dados[i] as 4) + passo];
    if (novo) regra({ dados: d.dados.map((f, j) => (j === i ? novo : f)), codigo: n.codigo.map((c, j) => (j === i ? rolarPosicao(novo) : c)) });
  };
  const usarValor = (i: number, v: number) => {
    if (livre) return;
    const certo = n.codigo[i] === v, k = `${i}-${v}`;
    if (ajusta) { if (!certo) regra({ codigo: n.codigo.map((c, j) => (j === i ? v : c)) }); return; }
    if (certo) onGravar({ reveladas: d.dados.flatMap((_, j) => ((j === i ? !d.reveladas[j] : d.reveladas[j]) ? [j + 1] : [])) });
    else onGravar({ riscos: d.riscos.includes(k) ? d.riscos.filter((r) => r !== k) : [...d.riscos, k] });
  };
  const mudarTolerancia = (passo: number) => {
    const max = Math.max(1, Math.min(TOLERANCIA_MAX, d.toleranciaMax + passo));
    onGravar({ toleranciaMax: max, tolerancia: Math.max(0, max - (d.toleranciaMax - d.tolerancia)) });
  };
  const usarContramedida = (c: Contramedida) => {
    const doModelo = MODELOS_DE_PORTA.find((m) => m.nome === n.modelo && m.contramedida === c);
    onGravar({ contramedida: c, contramedidaTexto: doModelo?.texto ?? CONTRAMEDIDAS[c].texto, marcadorId: null });
  };
  const visibilidade = n.visivel ? "Visível para os jogadores" : "Escondida dos jogadores";
  const Olho = n.visivel ? Eye : EyeOff;
  const olho = (
    <Botao className="olh tip" onClick={() => onGravar({ visivel: !n.visivel })} aria-pressed={n.visivel} aria-label={visibilidade} data-t={visibilidade}>
      <Olho size={17} strokeWidth={1.9} aria-hidden />
    </Botao>
  );
  const rolar = !livre && (ajusta || !ultima);

  return (
    <JanelaDesafio titulo="Desafio de Acesso" largura={g.larguraJanela} porta={porta} onFechar={onFechar} testId="desafio-janela"
      classe={`nar ${livre ? "verde" : zerou ? "verm" : ""}`} estilo={{ ["--pn" as string]: g.colunas, ["--fs" as string]: "17px" }}>
      <Meta desafio={d} travada={!livre} />
      <div className="palco">
        <svg className="fio" viewBox={`0 0 ${g.largura} ${g.altura}`} height={g.altura} style={{ width: g.largura }} aria-hidden="true">
          <path className="ps" d={ajusta ? "M0 0" : d.leituras.slice(0, livre ? undefined : -1).map((l) => g.linha(l.v)).join("") || "M0 0"} />
          <path className="sg" d={g.linha(n.codigo)} />
          <path className="at" d={foco && !sobre ? g.linha(foco.v) : "M0 0"} />
          <path className="hv" d={sobre ? g.linha(sobre.v) : "M0 0"} />
          <path className={`pu ${pulso}`} pathLength={100} d={ultima && !ajusta ? g.linha(ultima.v) : "M0 0"} />
        </svg>
        <div className="rede">
          <span className="pt">
            {rolar ? (
              <Botao className="dhx dado" onClick={() => regra({})} aria-label="Rolar de novo" onMouseEnter={() => setDica("Rolar de novo")} onMouseLeave={() => setDica(null)}>
                <Hexagono /><Dices size={18} strokeWidth={1.9} aria-hidden />
              </Botao>
            ) : <span className="tk" title={ultima?.op.nome}>{ultima?.op.sigla}</span>}
          </span>
          {d.dados.map((faces, i) => (
            <div key={i} className="cv" style={{ height: g.altura, ["--hf" as string]: g.fundoDoHex[i] }}>
              {Array.from({ length: faces }, (_, k) => faces - k).map((v) => {
                const k = `${i}-${v}`, on = n.codigo[i] === v, x = d.riscos.includes(k), rev = on && !!d.reveladas[i], at = !!foco && foco.v[i] === v, c = g.celula(i, v);
                const rotulo = ajusta ? (on ? `${ordinal(i)}: ${v}` : `Trocar a ${ordinal(i)} para ${v}`)
                  : on ? `${rev ? "Esconder" : "Revelar"} a ${ordinal(i)}: ${v}` : x ? `Tirar o risco do ${v} na ${ordinal(i)}` : `Riscar o ${v} da ${ordinal(i)}`;
                return (
                  <Botao key={v} className={`v ${on ? "on" : ""} ${at ? (on ? "ig" : "at") : ""} ${x && !on ? "x" : ""}`} data-testid={`desafio-valor-${k}`}
                    style={{ left: c.x, top: c.y, width: c.w, height: c.h, ["--t" as string]: `${c.t}px` }}
                    onClick={() => { usarValor(i, v); setDica(null); }} onMouseEnter={() => { if (!livre) setDica(rotulo); }} onMouseLeave={() => setDica(null)} aria-label={rotulo}>
                    <Hexagono /><span>{v}</span>
                    {rev && <i className="ol" aria-hidden="true"><Eye size={12} strokeWidth={2.4} /></i>}
                  </Botao>
                );
              })}
            </div>
          ))}
          <IconeHex className="fim" icone={livre ? LockOpen : Lock} tamanho={17} traco={2} />
        </div>
        {ajusta ? (
          <div className="dds ed" style={{ gridTemplateColumns: g.colunas }}><span />
            {d.dados.map((f, i) => (
              <span key={i} className="dd">
                <Botao onClick={() => mudarDado(i, -1)} disabled={f === DADOS_DO_CODIGO[0]} aria-label={`Dado menor na ${ordinal(i)}`}><ChevronLeft size={15} strokeWidth={2.4} aria-hidden /></Botao>
                <b>d{f}</b>
                <Botao onClick={() => mudarDado(i, 1)} disabled={f === DADOS_DO_CODIGO[DADOS_DO_CODIGO.length - 1]} aria-label={`Dado maior na ${ordinal(i)}`}><ChevronRight size={15} strokeWidth={2.4} aria-hidden /></Botao>
              </span>
            ))}
          </div>
        ) : <NomesDosDados dados={d.dados} colunas={g.colunas} />}
        {dica ? <div className="leg"><b>{dica}</b></div>
          : livre ? <div className="leg ve"><b>{d.superado || noPonto ? "Proteção superada" : "Porta destrancada"}</b></div>
            : !ajusta && acao && ultima ? <div className="leg">{ultima.op.nome} · Tentativa <b>{acao.feitas + 1} de {acao.max}</b></div>
              : !ajusta && ultima?.f && ultima.f.depois === d.tolerancia ? <div className="leg am">Fim da ação{ultima.f.antes > ultima.f.depois && <> · Tolerância <b>{ultima.f.antes} → {ultima.f.depois}</b></>}</div>
                : <div className="leg os"><EyeOff size={13} strokeWidth={2} aria-hidden />Só você vê o Código</div>}
      </div>

      {ajusta ? (
        <div className="aj">
          <div className="la"><b>Dados</b><Passo valor={posicoes} rotulo="dados"
            menos={() => { if (posicoes > POSICOES_MIN) regra({ dados: d.dados.slice(0, -1), codigo: n.codigo.slice(0, -1) }); }}
            mais={() => { const f = d.dados[posicoes - 1]; if (posicoes < POSICOES_MAX) regra({ dados: [...d.dados, f], codigo: [...n.codigo, rolarPosicao(f)] }); }} /></div>
          <div className="la"><b>Leitura</b><span className="seg">
            <Botao aria-pressed={!conf} onClick={() => { if (conf) regra({ leitura: "direcional", codigo: n.codigo }); }}>Direcional</Botao>
            <Botao aria-pressed={conf} onClick={() => { if (!conf) regra({ leitura: "confirmacao", codigo: n.codigo }); }}>Confirmação</Botao>
          </span></div>
          <div className="la"><b>Tolerância</b><Passo valor={d.toleranciaMax} rotulo="Tolerância" menos={() => mudarTolerancia(-1)} mais={() => mudarTolerancia(1)} /></div>
          <div className="la" style={{ minHeight: 30 }}><b>Contramedida</b>{olho}</div>
          <div className="qt">
            {ESCOLHAS.map((c) => {
              const Icone = ICONE[c];
              return <Botao key={c} className="jf-tile jf-tile--alto" aria-pressed={n.contramedida === c} onClick={() => usarContramedida(c)}><Icone size={17} strokeWidth={1.8} aria-hidden />{CONTRAMEDIDAS[c].nome}</Botao>;
            })}
          </div>
          <p style={{ margin: 0, minHeight: 36, font: "12.5px/18px var(--font-corpo), 'Exo 2', sans-serif", color: "#9db6c8" }}>{d.contramedida}</p>
        </div>
      ) : (
        <>
          {!livre && !zerou && (
            <div className="cml">
              <IconeHex icone={ICONE[n.contramedida]} />
              <span><b>{CONTRAMEDIDAS[n.contramedida].nome}</b><p>{d.contramedida}</p></span>
              {olho}
            </div>
          )}
          {zerou && (
            <>
              <div className="cm"><b>Contramedida</b>{d.contramedida}</div>
              <div className="acao duo"><AcoesDaContramedida desafio={d} temMarcador={temMarcador} onGravar={onGravar} onMarcador={onMarcador} /></div>
            </>
          )}
          {estado === "fechada" && !noPonto && <div className="acao"><Botao className="botao botao--solid botao--largo" onClick={onAbrir}><DoorOpen size={18} strokeWidth={2.2} aria-hidden />Abrir a porta</Botao></div>}
          {ultima && (
            <Leituras desafio={d} rotulo="Tentativas" sobre={setSobre} novas={aoAbrir} verPosicao
              altura={zerou ? (g.alto && !d.presa && n.contramedida !== "alterar" ? 72 : 108) : 180} />
          )}
        </>
      )}

      <div className="rod">
        {ajusta ? <Quieto icone={List} onClick={onTrocarModelo}>Trocar modelo</Quieto>
          : livre ? <Quieto icone={LockKeyhole} onClick={() => onGravar(d.superado ? { ...RECOMECO, tolerancia: d.toleranciaMax } : { acoes: {}, tolerancia: d.toleranciaMax }, { estado: "trancada", desfazivel: true })}>Trancar</Quieto>
            : <Quieto icone={LockOpen} onClick={() => onGravar({}, { estado: "fechada", desfazivel: true })}>Destrancar</Quieto>}
        <span style={{ display: "flex", marginLeft: "auto" }}>
          {temDesfazer && <Quieto icone={Undo2} onClick={onDesfazer} data-testid="desafio-desfazer">Desfazer</Quieto>}
          {!ajusta && <Quieto icone={Trash2} onClick={onTirar} data-testid="desafio-tirar-daqui">{noPonto ? "Tirar a proteção" : "Tirar da porta"}</Quieto>}
          {!livre && !ajusta && <Quieto icone={SlidersHorizontal} onClick={() => setAjusta(true)} data-testid="desafio-ajustar">Ajustar</Quieto>}
          {ajusta && <Quieto icone={Check} traco={2.4} destaque onClick={() => { setAjusta(false); onPronto(); }}>Pronto</Quieto>}
        </span>
      </div>
    </JanelaDesafio>
  );
}
