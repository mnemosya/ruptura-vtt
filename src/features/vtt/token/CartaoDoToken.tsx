"use client";

/**
 * O cartão do token: abre ao lado dele no botão direito, com ou sem ficha.
 * O narrador controla qualquer um; o jogador, o que é dele, e nos outros só
 * marca e olha. O que a pessoa não pode fazer não chega aqui. Condições e
 * Editar têm tela própria.
 */

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Activity, ChevronRight, CircleUserRound, Copy, CopyPlus, FilePlus, FileText, Hexagon, ImageUp, Minimize2, Pencil, Swords, Trash2, type LucideIcon } from "lucide-react";
import { TAMANHOS, type TamanhoCriatura } from "@/lib/vtt/hex";
import { pegadaEfetiva } from "../dominio/pegada";
import { Moldura } from "../combate/CartaoDeAcao";
import { IconeDaCondicao } from "../combate/icones";
import { estiloVar } from "../combate/pecas";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import type { LadoToken, TokenApresentacao } from "../dominio/tokenApresentacao";
import "./token.css";

export const COR_DO_TOKEN: Record<LadoToken, string> = { pj: "#45b8c9", pn: "#e0455f", neutro: "#8ea0bd" };
const LADO: Record<LadoToken, string> = { pj: "PJ", pn: "PN", neutro: "Neutro" };
const NIVEIS: Partial<Record<CondicaoSlug, number>> = { contundido: 2, envenenado: 3, lento: 2, ofuscado: 2, queimando: 3, sangrando: 3 };
const EM_ORDEM = (Object.keys(CONDICOES) as CondicaoSlug[]).sort((a, b) => CONDICOES[a].rotulo.localeCompare(CONDICOES[b].rotulo, "pt-BR"));

/** Um ladrilho que liga e desliga. */
export interface Chave { id: string; nome: string; icone: LucideIcon; ligada: boolean; onMudar: () => void }
export interface EdicaoDoToken { nome?: string; lado?: LadoToken; tamanho?: TamanhoCriatura; pvMax?: number | null; peMax?: number | null; manaMax?: number | null }

function hexagonos(tam: TamanhoCriatura): string[] {
  const raio = { pequeno: 3.2, medio: 5, grande: 4, enorme: 3.2, colossal: 2.3 }[tam];
  const pts = pegadaEfetiva({ categoria: tam, orientacao: 0, pegadaPersonalizada: null }).map(({ q, r }) => [raio * Math.sqrt(3) * (q + r / 2), raio * 1.5 * r]);
  const meio = (i: number) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2, cx = meio(0), cy = meio(1);
  return pts.map(([x, y]) => Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return `${(x - cx + (raio - 0.5) * Math.cos(a)).toFixed(2)},${(y - cy + (raio - 0.5) * Math.sin(a)).toFixed(2)}`;
  }).join(" "));
}
const celulas = (tam: TamanhoCriatura) => pegadaEfetiva({ categoria: tam, orientacao: 0, pegadaPersonalizada: null }).length;

/** Guarda ao sair do campo, no Enter ou quando o cartão fecha. */
function Campo({ valor, rotulo, numero, className, onGuardar }: { valor: string; rotulo: string; numero?: boolean; className?: string; onGuardar: (v: string) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  const agora = useRef({ texto, valor, onGuardar });
  agora.current = { texto, valor, onGuardar };
  const guardar = () => {
    const x = agora.current;
    if (x.texto === null) return;
    agora.current = { ...x, texto: null };
    if (x.texto.trim() !== x.valor) x.onGuardar(x.texto.trim());
  };
  useEffect(() => guardar, []);
  return (
    <input type="text" className={className} aria-label={rotulo} value={texto ?? valor} placeholder={numero ? "0" : undefined} inputMode={numero ? "numeric" : undefined} maxLength={numero ? 4 : 80} autoComplete="off"
      onFocus={(e) => e.currentTarget.select()} onChange={(e) => setTexto(numero ? e.target.value.replace(/\D/g, "") : e.target.value)} onBlur={() => { guardar(); setTexto(null); }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key.startsWith("Arrow")) e.stopPropagation(); }} />
  );
}

function Linha({ Icone, nome, sub, fim, teclas, tipo = "", onClick }: { Icone: LucideIcon; nome: string; sub?: string; /** Abre outra tela; o texto vem antes da seta. */ fim?: string; teclas?: string; tipo?: string; onClick: () => void }) {
  return (
    <button type="button" className={`u lg um${tipo && ` ${tipo}`}`} onClick={onClick}>
      <Icone size={18} strokeWidth={1.7} aria-hidden="true" /><span><b>{nome}</b>{sub && <small>{sub}</small>}</span>
      {fim !== undefined && <span className="tkq">{fim}<ChevronRight size={16} strokeWidth={2} aria-hidden="true" /></span>}
      {teclas && <span className="tkq" aria-hidden="true">{teclas}</span>}
    </button>
  );
}
function Ladrilho({ icone, nome, ligado, onClick }: { icone: ReactNode; nome: string; ligado: boolean; onClick: () => void }) {
  return <button type="button" className="u tile" aria-pressed={ligado} onClick={onClick}>{icone}<span className="nq">{nome}</span></button>;
}

/** O que só o narrador faz com o token. */
export interface ComandosDoNarrador {
  /** Devolve o que o servidor recusou. */ onEditar: (e: EdicaoDoToken) => Promise<string | null>;
  onGirarForma?: () => void; onCriarFicha?: () => void; onCopiar: () => void; teclasDeCopiar: string; onDuplicar?: () => void; onRemover: () => void;
}
/** O token dos outros, sem retrato, não tem nada para o jogador abrir. */
export const temCartao = (t: TokenApresentacao, narrador: boolean) => narrador || !!t.retrato || (!!t.characterId && t.podeControlar);

export function CartaoDoToken({ token: gravado, ancora, folga, telaInicial = "menu", grupos, condicoes, onCondicao, narrador, onAcoesRapidas, onAbrirFicha, onAbrirNoCanto, onRetrato, onVerRetrato, onFechar }: {
  token: TokenApresentacao; ancora: { x: number; y: number }; folga: number; telaInicial?: "menu" | "editar";
  grupos: readonly { nome: string; chaves: readonly Chave[] }[];
  /** Nível de cada uma que está valendo. */ condicoes: Readonly<Partial<Record<CondicaoSlug, number>>>;
  /** `nivel` 0 tira. */ onCondicao?: (slug: CondicaoSlug, nivel: number) => void;
  narrador?: ComandosDoNarrador;
  onAcoesRapidas?: () => void; onAbrirFicha?: () => void; onAbrirNoCanto?: () => void; onRetrato?: () => void; onVerRetrato?: () => void; onFechar: () => void;
}) {
  const [tela, setTela] = useState<"menu" | "condicoes" | "editar">(telaInicial);
  const [erro, setErro] = useState<string | null>(null);
  // O token muda de tamanho com o cartão aberto; o cartão não anda sob o mouse.
  const [lugar] = useState({ ancora, folga });
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  /** Mostra na hora o que foi pedido, até a última resposta voltar. */
  const [pedido, setPedido] = useState<EdicaoDoToken>({});
  const emCurso = useRef(0);
  const token: TokenApresentacao = { ...gravado, ...pedido };
  const editar = (e: EdicaoDoToken) => {
    if (!narrador) return;
    setErro(null);
    setPedido((p) => ({ ...p, ...e }));
    emCurso.current++;
    void narrador.onEditar(e).then((x) => {
      emCurso.current--;
      if (!vivo.current) return;
      if (x) setErro(x);
      if (!emCurso.current) setPedido({});
    });
  };
  const comFicha = token.characterId !== null;
  // Só a ficha guarda o nível.
  const comNivel = comFicha ? EM_ORDEM.filter((s) => NIVEIS[s]) : [];
  const ativas = EM_ORDEM.filter((s) => condicoes[s]).map((s) => `${CONDICOES[s].rotulo}${comNivel.includes(s) ? ` ${condicoes[s]}` : ""}`);
  const maximo = (chave: "pvMax" | "peMax" | "manaMax", nome: string) => (
    <label>{nome}<Campo numero rotulo={`${nome} máximo`} valor={token[chave] ? String(token[chave]) : ""} onGuardar={(v) => editar({ [chave]: Number(v) || null })} /></label>
  );
  const eFecha = (f: () => void) => () => { onFechar(); f(); };
  const retrato = (
    <>
      {onVerRetrato && <Linha Icone={CircleUserRound} nome="Ver retrato" onClick={eFecha(onVerRetrato)} />}
      {onRetrato && <Linha Icone={ImageUp} nome={token.retrato ? "Trocar retrato" : "Pôr retrato"} sub={token.retrato ? undefined : `Sem imagem, mostra ${token.sigla}`} fim="" onClick={eFecha(onRetrato)} />}
    </>
  );

  return (
    <Moldura key={tela} ancora={lugar.ancora} folga={lugar.folga} tipo="tk" refazer={`${tela}${ativas.length}${erro ?? ""}`} onVoltar={tela === "menu" ? undefined : () => { setErro(null); setTela("menu"); }} onFechar={() => onFechar()}
      titulo={tela === "condicoes" ? "Condições" : tela === "editar" ? "Editar" : token.nome}
      sub={tela === "menu" ? [LADO[token.lado], TAMANHOS[token.tamanho].rotulo, narrador && (comFicha ? "com ficha" : "sem ficha")].filter(Boolean).join(" · ") : token.nome}>
      <div className="tk-corpo" data-tela={tela}>
        {tela === "menu" && (
          <>
            {grupos.map((g) => (
              <div key={g.nome} className="pzg" role="group" aria-label={g.nome}>
                <span className="grp"><span>{g.nome}</span></span>
                <div className="mbs t3">{g.chaves.map((c) => <Ladrilho key={c.id} icone={<c.icone size={19} strokeWidth={1.6} aria-hidden="true" />} nome={c.nome} ligado={c.ligada} onClick={c.onMudar} />)}</div>
              </div>
            ))}
            <div className="ls">
              {onAcoesRapidas && <Linha Icone={Swords} nome="Ações rápidas" teclas="Shift A" onClick={eFecha(onAcoesRapidas)} />}
              {onCondicao && <Linha Icone={Activity} nome="Condições" sub={ativas.join(" · ") || undefined} fim={ativas.length ? String(ativas.length) : ""} onClick={() => setTela("condicoes")} />}
              {narrador && <Linha Icone={Pencil} nome="Editar" sub={comFicha ? "Lado, tamanho, retrato" : "Nome, lado, tamanho, retrato"} fim="" onClick={() => setTela("editar")} />}
              {onAbrirFicha && (
                <div className="tk-par">
                  <Linha Icone={FileText} nome="Abrir ficha" onClick={eFecha(onAbrirFicha)} />
                  {onAbrirNoCanto && <button type="button" className="u lg um" aria-label="Abrir no canto" onClick={eFecha(onAbrirNoCanto)}><Minimize2 size={16} strokeWidth={1.7} aria-hidden="true" /><b>No canto</b></button>}
                </div>
              )}
              {!narrador && retrato}
              {narrador && (
                <>
                  {narrador.onCriarFicha && <Linha Icone={FilePlus} nome="Criar ficha" onClick={eFecha(narrador.onCriarFicha)} />}
                  <Linha Icone={Copy} nome="Copiar" teclas={narrador.teclasDeCopiar} onClick={eFecha(narrador.onCopiar)} />
                  {narrador.onDuplicar && <Linha Icone={CopyPlus} nome="Duplicar" onClick={eFecha(narrador.onDuplicar)} />}
                  <Linha Icone={Trash2} nome={comFicha ? "Tirar do mapa" : "Remover"} tipo="pg" onClick={eFecha(narrador.onRemover)} />
                </>
              )}
            </div>
          </>
        )}
        {tela === "condicoes" && onCondicao && (
          <>
            {comNivel.length > 0 && (
              <div className="pzg">
                <span className="grp"><span>Com nível</span></span>
                <div className="tkn">
                  {comNivel.map((s) => (
                    <div key={s} className={condicoes[s] ? "on" : ""}>
                      <IconeDaCondicao slug={s} tam={16} traco={1.8} /><b>{CONDICOES[s].rotulo}</b>
                      <div className="seg" role="group" aria-label={CONDICOES[s].rotulo}>
                        {Array.from({ length: NIVEIS[s]! }, (_, i) => i + 1).map((n) => (
                          <button key={n} type="button" className="u" aria-pressed={condicoes[s] === n} aria-label={`${CONDICOES[s].rotulo} ${n}`} onClick={() => onCondicao(s, condicoes[s] === n ? 0 : n)}>{n}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="pzg">
              {comNivel.length > 0 && <span className="grp"><span>Sem nível</span></span>}
              <div className="mbs t3">
                {EM_ORDEM.filter((s) => !comNivel.includes(s)).map((s) => <Ladrilho key={s} icone={<IconeDaCondicao slug={s} tam={19} traco={1.6} />} nome={CONDICOES[s].rotulo} ligado={!!condicoes[s]} onClick={() => onCondicao(s, condicoes[s] ? 0 : 1)} />)}
              </div>
            </div>
          </>
        )}
        {tela === "editar" && narrador && (
          <>
            {!comFicha && <div className="tkc"><em>Nome</em><Campo className="tki" rotulo="Nome" valor={token.nome} onGuardar={(nome) => { if (nome) editar({ nome }); }} /></div>}
            <div className="tkc"><em>Lado</em>
              <div className="seg" role="group" aria-label="Lado">
                {(Object.keys(LADO) as LadoToken[]).map((l) => <button key={l} type="button" className="u" aria-pressed={token.lado === l} style={estiloVar({ "--k": COR_DO_TOKEN[l] })} onClick={() => { if (token.lado !== l) editar({ lado: l }); }}><i className="tk-pt" />{LADO[l]}</button>)}
              </div>
            </div>
            <div className="tkc"><em>Tamanho<i>{celulas(token.tamanho)} {celulas(token.tamanho) === 1 ? "célula" : "células"}</i></em>
              <div className="mbs t5">
                {(Object.keys(TAMANHOS) as TamanhoCriatura[]).map((t) => (
                  <Ladrilho key={t} nome={TAMANHOS[t].rotulo} ligado={token.tamanho === t} onClick={() => { if (token.tamanho !== t) editar({ tamanho: t }); }}
                    icone={<svg width="26" height="26" viewBox="-13 -13 26 26" aria-hidden="true">{hexagonos(t).map((p) => <polygon key={p} className="tk-hx" points={p} />)}</svg>} />
                ))}
              </div>
            </div>
            {!comFicha && <div className="tkc"><em>Máximos</em><div className="tk3">{maximo("pvMax", "PV")}{maximo("peMax", "PE")}{maximo("manaMax", "Mana")}</div></div>}
            {erro && <p className="tk-erro" role="alert">{erro}</p>}
            <div className="ls">
              {narrador.onGirarForma && <Linha Icone={Hexagon} nome="Girar a forma" onClick={narrador.onGirarForma} />}
              {retrato}
            </div>
          </>
        )}
      </div>
    </Moldura>
  );
}
