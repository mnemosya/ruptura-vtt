"use client";

/**
 * O cartão de recursos, no canto de cima. Clicar no número abre um
 * campo: aceita o valor novo ou uma conta ("-4", "+2").
 */

import type { Catalogos } from "./arsenal";
import { blocosDoItem } from "./descricao";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Bandage, HeartCrack, Minus, Plus, X } from "lucide-react";
import { type Etiqueta, IconeDaEtiqueta } from "./etiquetas";
import { limiteSobrecarga } from "@/lib/character";
import { subscribeToCharacterRealtime } from "@/lib/realtime/tableRealtime";
import type { HudMutationInput, HudResourceId, SelectedTokenHudData } from "@/lib/vtt/hudTypes";
import { mutateSelectedTokenHudAction, readSelectedTokenHudAction } from "../acoes/hudActions";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { createPortal } from "react-dom";
import { useDicaPortal } from "../painel/ui/DicaPortal";
import { MenuContextual } from "../shell/MenuContextual";
import { PecasDaArmadura, itemDeReparar, type Reparar } from "./Armadura";
import { MarcadorNoCartao } from "./Colapso";
import { NIVEIS_DA_CONDICAO, textoDaCondicao } from "./condicoes";
import { type EstadoDoCorpo, nomeDoFerimento, nomeSemSentidos, quedasDe } from "./estado";
import { type Efeito, duracaoDe, nomeDoEfeito, sobreASintonia } from "./efeitos";
import { EFEITO_VISIBILIDADE, NOME_VISIBILIDADE } from "@/lib/vtt/visibilidade";
import { IconeVisibilidade } from "../shell/VisibilidadeToken";
import { IconeDaCondicao, IconeDaMagia } from "./icones";
import { corDoLado, estiloVar, fundo } from "./pecas";
import { FRACAO_CRITICA } from "@/lib/character/vitais";
import { usePresos } from "./animacao/ateOImpacto";
import "./dano.css";

/** Recursos de um token, em dia com a ficha; escreve em fila para dois cliques rápidos somarem. `guardar`: quem já foi lido volta na hora, e a releitura corrige. */
export function useRecursosDoToken(campaignId: string, tokenId: string | null, revisao: number | string, onErro: (e: string) => void, guardar = false) {
  const [lido, setDados] = useState<SelectedTokenHudData | null>(null);
  const guardados = useRef(new Map<string, SelectedTokenHudData>());
  useEffect(() => { if (guardar && lido) guardados.current.set(lido.tokenId, lido); }, [guardar, lido]);
  const dados = lido?.tokenId === tokenId ? lido : (tokenId && guardados.current.get(tokenId)) || null;
  const atualRef = useRef(tokenId);
  atualRef.current = tokenId;
  const dadosRef = useRef(dados);
  dadosRef.current = dados;
  const pendentes = useRef(0);
  const fila = useRef<Promise<void>>(Promise.resolve());

  const ler = useCallback(async () => {
    const id = atualRef.current;
    if (!id) return;
    const r = await readSelectedTokenHudAction({ campaignId, tokenId: id }).catch(() => null);
    if (r?.ok && r.data && atualRef.current === id && pendentes.current === 0) setDados(r.data);
  }, [campaignId]);
  useEffect(() => { void ler(); }, [ler, tokenId, revisao]);

  const characterId = dados?.characterId ?? null;
  useEffect(() => {
    if (!characterId) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const sair = subscribeToCharacterRealtime({ characterId, onChange: () => { clearTimeout(t); t = setTimeout(() => void ler(), 150); } });
    return () => { clearTimeout(t); sair(); };
  }, [characterId, ler]);

  const mudar = useCallback((mutation: HudMutationInput) => {
    const id = atualRef.current;
    if (!id) return;
    if (mutation.type === "resource") {
      setDados((atual) => {
        const d = atual?.tokenId === id ? atual : guardados.current.get(id);
        return d?.resources[mutation.resource] ? { ...d, resources: { ...d.resources, [mutation.resource]: { ...d.resources[mutation.resource]!, atual: mutation.value } } } : atual;
      });
    }
    if (mutation.type === "mit" || mutation.type === "pd") {
      setDados((atual) => {
        const d = atual?.tokenId === id ? atual : guardados.current.get(id), a = d?.armadura;
        if (!d || !a) return atual;
        if (mutation.type === "pd") return a.escudo?.instanceId === mutation.instanceId ? { ...d, armadura: { ...a, escudo: { ...a.escudo, pd: mutation.value } } } : atual;
        const r = mutation.regiao, peca = r && a.pecas[r];
        return r && peca ? { ...d, armadura: { ...a, pecas: { ...a.pecas, [r]: { ...peca, mit: mutation.value } } } } : atual;
      });
    }
    pendentes.current++;
    fila.current = fila.current.then(async () => {
      let r = await mutateSelectedTokenHudAction({ campaignId, tokenId: id, mutation }).catch(() => null);
      // A ficha foi gravada por outra pessoa no mesmo instante: o valor
      // pedido é absoluto, então tentar de novo não soma duas vezes.
      if (r && !r.ok) r = await mutateSelectedTokenHudAction({ campaignId, tokenId: id, mutation }).catch(() => null);
      pendentes.current--;
      if (atualRef.current !== id) return;
      if (r?.ok && r.data) { if (pendentes.current === 0) setDados(r.data); return; }
      onErro(r?.error ?? "Falha de rede: o valor não mudou.");
      void ler();
    });
  }, [campaignId, ler, onErro]);

  return { dados, mudar, reler: ler };
}

/** "13" troca; "-4" e "+2" somam ao que está lá. `null` = não é número. */
export function lerValor(texto: string, atual: number): number | null {
  const t = texto.trim().replace(/[–—−]/g, "-");
  if (!/^[+-]?\d{1,4}$/.test(t)) return null;
  return /^[+-]/.test(t) ? atual + Number(t) : Number(t);
}

const NOME: Record<HudResourceId, string> = { pv: "PV", pe: "PE", mana: "Mana" };

/** Enquanto o golpe não chega no mapa, vale o que estava antes dele. */
export function useSegurado<T>(preso: boolean, valor: T): T {
  const visto = useRef(valor);
  if (!preso) visto.current = valor;
  return preso ? visto.current : valor;
}

/** O cartão e a tela respondem um instante depois de o golpe acertar no mapa: primeiro o impacto, depois a reação. */
export const DEPOIS_DO_IMPACTO_MS = 50;
/** Quem espera o golpe segue esperando esse instante a mais. */
export function useAteDepoisDoImpacto(tokenId: string, momento: "golpe" | "selo"): boolean {
  const preso = usePresos(momento).has(tokenId), [ainda, setAinda] = useState(preso);
  useEffect(() => {
    if (preso) { setAinda(true); return; }
    const t = setTimeout(() => setAinda(false), DEPOIS_DO_IMPACTO_MS);
    return () => clearTimeout(t);
  }, [preso]);
  return preso || ainda;
}

/** PV críticos: o mesmo ponto em que a ficha avisa. */
export const pvCriticos = (atual: number, max: number) => max > 0 && atual > 0 && atual <= max * FRACAO_CRITICA;

/** Quanto um recurso acabou de cair. `n` muda a cada queda, para a animação recomeçar. */
type Baixa = { n: number; delta: number; em: number };
const RECURSOS: readonly HudResourceId[] = ["pv", "pe", "mana"];
/** Enquanto o número ainda está na tela, a queda seguinte soma nele. */
const TEMPO_DA_BAIXA = 1400;
function useBaixas(tokenId: string, r: SelectedTokenHudData["resources"]) {
  const antes = useRef<{ id: string; v: Partial<Record<HudResourceId, number>> } | null>(null);
  const [baixas, setBaixas] = useState<Partial<Record<HudResourceId, Baixa>>>({});
  const pv = r.pv?.atual, pe = r.pe?.atual, mana = r.mana?.atual;
  useEffect(() => {
    const agora = { pv, pe, mana }, a = antes.current;
    antes.current = { id: tokenId, v: agora };
    if (!a || a.id !== tokenId) return;
    const caiu = RECURSOS.flatMap((k) => { const x = a.v[k], y = agora[k]; return x != null && y != null && y < x ? [[k, x - y] as const] : []; });
    if (!caiu.length) return;
    const em = Date.now();
    setBaixas((b) => { const p = { ...b }; for (const [k, d] of caiu) { const o = b[k]; p[k] = { n: (o?.n ?? 0) + 1, delta: d + (o && em - o.em < TEMPO_DA_BAIXA ? o.delta : 0), em }; } return p; });
  }, [tokenId, pv, pe, mana]);
  return baixas;
}

function Numero({ nome, atual, max, editavel, baixa, onMudar }: { nome: string; atual: number; max: number; editavel: boolean; baixa?: Baixa; onMudar: (v: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  const confirmar = () => {
    const v = texto === null ? null : lerValor(texto, atual);
    setTexto(null);
    if (v !== null && v !== atual) onMudar(Math.min(max, v));
  };
  return (
    <span className={editavel ? "nu ed" : "nu"}>
      <span className="ro">{nome}</span>
      {texto !== null ? (
        <input className="vl" autoFocus value={texto} inputMode="numeric" aria-label={nome} style={{ width: `${Math.max(2, texto.length)}ch` }}
          onFocus={(e) => e.currentTarget.select()} onChange={(e) => setTexto(e.target.value)} onBlur={confirmar}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") confirmar(); if (e.key === "Escape") setTexto(null); }} />
      ) : !editavel ? <span className="vl">{atual}</span> : (
        <button type="button" className="u vl" aria-label={`${nome}: ${atual} de ${max}`} onClick={() => setTexto(String(atual))}>{atual}</button>
      )}
      <span className="mx">/{max}</span>
      {editavel && texto === null && (
        <>
          <button type="button" className="u pmb me" aria-label={`Tirar 1 de ${nome}`} onClick={() => onMudar(atual - 1)}><Minus size={12} strokeWidth={3} /></button>
          <button type="button" className="u pmb ma" aria-label={`Somar 1 a ${nome}`} disabled={atual >= max} onClick={() => onMudar(atual + 1)}><Plus size={12} strokeWidth={3} /></button>
        </>
      )}
      {baixa && <span key={baixa.n} className="dl" aria-hidden="true">–{baixa.delta}</span>}
    </span>
  );
}

/** Uma etiqueta da fileira de condições e efeitos. Com `tirar`, o clique a remove. */
function Ficha({ dica: texto, magica, tirar, rotulo, children }: { dica?: ReactNode; magica?: boolean; tirar?: () => void; rotulo?: string; children: ReactNode }) {
  const { alvo, dica } = useDicaPortal(texto, { lado: "abaixo", frase: true, noInicio: true });
  const classe = magica ? "ch mg" : "ch", ouvir = texto ? alvo : {};
  return (
    <>
      {tirar
        ? <button type="button" className={`u ${classe}`} aria-label={rotulo} onClick={tirar} {...ouvir}>{children}<X size={11} strokeWidth={2.6} aria-hidden="true" /></button>
        : <span className={classe} {...ouvir}>{children}</span>}
      {texto && dica}
    </>
  );
}
/** O nível de uma condição, em traços: os apagados são o que falta para o máximo. */
const Degraus = ({ nivel, max }: { nivel: number; max: number }) => (
  <span className="dg" role="img" aria-label={`Nível ${nivel} de ${max}`}>{Array.from({ length: max }, (_, i) => <span key={i} data-on={i < nivel || undefined} />)}</span>
);
/** O que faz e, mais apagado, como acaba. */
const DicaEmLinhas = ({ titulo, faz, sai }: { titulo?: string; faz?: string | null; sai?: string }) => (
  <span className="rv-dica-linhas">{titulo && <b>{titulo}</b>}{faz && <span>{faz}</span>}{sai && <small>{sai}</small>}</span>
);

export function CartaoDeRecursos({ sente, onConsertar, onReparar, catalogos, token, dados, corpo, etiquetas, onTirarEtiqueta, efeitos, rodada, onSegmento, onTirarFerimento, onEncerrar, onMudar, onAbrirFicha, onAquecerFicha }: {
  /** É o personagem de quem está olhando: o golpe sacode o cartão. */ sente?: boolean;
  /** Abre o Consertar de quem está agindo, já na armadura deste token. */ onConsertar?: () => void;
  /** Para a descrição da peça de armadura. */ catalogos?: Catalogos | null;
  /** O Kit de Reparo de quem está agindo, na armadura ou no escudo deste token. */ onReparar?: Reparar;
  /** Sem ela, o retrato e o nome são só leitura. */ onAbrirFicha?: () => void; onAquecerFicha?: () => void;
  corpo: EstadoDoCorpo | null; /** Turno preparado, Postura, Oculto, Mira… */ etiquetas: readonly Etiqueta[]; onTirarEtiqueta: (e: Etiqueta) => void; onSegmento: (seg: number, dim: "corpo" | "mente") => void; onTirarFerimento: (id: string) => void;
  token: TokenApresentacao; dados: SelectedTokenHudData; /** Magias que valem nele. */ efeitos: readonly Efeito[]; rodada: number; onEncerrar: (e: Efeito) => void; onMudar: (m: HudMutationInput) => void;
}) {
  const editavel = dados.canControl;
  const c = dados.character;
  const usada = c?.sobrecarga_usada_dia ?? 0;
  const limite = c ? limiteSobrecarga(c) : 0;
  // O dano entra na conta antes de o golpe aparecer: a barra, o número e o tremor esperam o impacto; o marcador de Colapso, o instante seguinte.
  const noAr = useAteDepoisDoImpacto(dados.tokenId, "golpe"), recursos = useSegurado(noAr, dados.resources);
  const queda = useSegurado(useAteDepoisDoImpacto(dados.tokenId, "selo"), corpo?.queda ?? null);
  const baixas = useBaixas(dados.tokenId, recursos);
  const emQueda = !!queda, pv = recursos.pv, pe = recursos.pe;
  const critico = !emQueda && !!pv && pvCriticos(pv.atual, pv.max), deficit = !emQueda && !!pe && pe.max > 0 && pe.atual <= 0;
  const treme = !sente ? "" : baixas.pv ? (baixas.pv.n % 2 ? " ta" : " tb") : baixas.pe ? (baixas.pe.n % 2 ? " la" : " lb") : "";
  const recurso = (id: HudResourceId) => {
    const r = recursos[id];
    if (!r || r.max <= 0) return null;
    const parte = { width: `${Math.max(0, Math.min(100, (r.atual / r.max) * 100))}%` };
    const b = baixas[id];
    const barra = <><i className={b ? (b.n % 2 ? "g ea" : "g eb") : "g"} style={parte} /><i className="w" style={parte} /></>;
    const numero = <Numero nome={NOME[id]} atual={r.atual} max={r.max} editavel={editavel && !noAr} baixa={b} onMudar={(value) => onMudar({ type: "resource", resource: id, value })} />;
    return id === "pv"
      ? <div className={critico ? "z pv crt" : "z pv"}>{numero}<span className="br">{barra}</span></div>
      : <div className={id === "pe" && deficit ? "z pe def" : `z ${id}`}><span className="f">{barra}</span>{numero}</div>;
  };
  const escudo = dados.armadura?.escudo && dados.armadura.escudo.max > 0 ? dados.armadura.escudo : null;
  /** Botão direito no escudo danificado: o Reparar, fora do cartão para o estilo dos recursos não pegar no menu. */
  const [menuDoEscudo, setMenuDoEscudo] = useState<{ x: number; y: number; em: HTMLElement } | null>(null);
  const parteDoEscudo = escudo ? { width: `${Math.max(0, Math.min(100, (escudo.pd / escudo.max) * 100))}%` } : undefined;
  const ferimentos = corpo?.ferimentos ?? [];
  const quem = (
    <>
      <span className={token.retrato ? "ros" : "ros x"}>
        <span style={token.retrato ? fundo(token.retrato) : undefined} />
        {!token.retrato && <b>{token.sigla}</b>}
      </span>
      <b className="no">{token.nome}</b>
    </>
  );
  /** As mesmas do mapa: em combate, as de um PN com ficha vêm do corpo, não do token. */
  const condicoes = corpo ? (Object.keys(corpo.cond) as CondicaoSlug[]) : token.condicoes;
  const ativas = (c?.condicoes_ativas ?? []).filter((x) => x.ativa !== false), visibilidade = token.visibilidade ?? [], metade = token.pvMetade === true;
  return (
    <div className={`cr ra so${queda ? " caiu" : ""}${treme}`} role="group" aria-label={`Recursos de ${token.nome}`} data-testid="combate-recursos" style={estiloVar({ "--k": corDoLado(token.lado) })}>
      {recurso("pv")}
      {onAbrirFicha
        ? <button type="button" className="u qm" aria-label={`Abrir a ficha de ${token.nome}`} data-testid="combate-abrir-ficha" onPointerEnter={onAquecerFicha} onFocus={onAquecerFicha} onClick={onAbrirFicha}>{quem}</button>
        : quem}
      <div className={escudo ? "dz dz3" : "dz"}>
        {recurso("pe")}{recurso("mana")}
        {escudo && (
          <div className="z pd" data-testid="combate-escudo" onContextMenu={onReparar && escudo.pd < escudo.max ? (e) => { e.preventDefault(); const em = e.currentTarget.closest<HTMLElement>(".cr")?.parentElement; if (em) setMenuDoEscudo({ x: e.clientX, y: e.clientY, em }); } : undefined}>
            <span className="f"><i className="g" style={parteDoEscudo} /><i className="w" style={parteDoEscudo} /></span>
            <Numero nome="PD" atual={escudo.pd} max={escudo.max} editavel={editavel} onMudar={(value) => onMudar({ type: "pd", instanceId: escudo.instanceId, value: Math.max(0, value) })} />
          </div>
        )}
      </div>
      {menuDoEscudo && onReparar && escudo && createPortal(<div className="pcf"><MenuContextual posicao={menuDoEscudo} alvo={escudo.nome} onFechar={() => setMenuDoEscudo(null)} itens={[itemDeReparar(onReparar, "pd", () => setMenuDoEscudo(null))]} /></div>, menuDoEscudo.em)}
      {dados.armadura && <PecasDaArmadura armadura={dados.armadura} de={token.nome} editavel={editavel} onMudar={onMudar} onConsertar={onConsertar} onReparar={onReparar} onAbrirFicha={onAbrirFicha} descrever={catalogos ? (slug) => blocosDoItem(slug, catalogos) : undefined} />}
      {c && (
        <div className="z sob" aria-label={`Sobrecarga: ${usada} de ${limite}`}>
          <span className="ls3">
            {Array.from({ length: Math.max(limite, usada) }, (_, i) => <span key={i} className={`ce1${i < usada ? " c" : ""}${i >= limite ? " x" : ""}`} />)}
          </span>
          <span className="bl3">Sobrecarga: {usada} de {limite}</span>
        </div>
      )}
      {(visibilidade.length + Number(metade) + condicoes.length + efeitos.length + ferimentos.length + etiquetas.length > 0 || queda || deficit) && (
        <div className="chs">
          {corpo && quedasDe(corpo).map((q) => <MarcadorNoCartao key={q.dim} q={q} onMudar={editavel ? (seg) => onSegmento(seg, q.dim) : undefined} />)}
          {deficit && <span className="clp slo pe" data-testid="combate-pe-deficit"><b>PE em déficit</b><em>–2 nos testes</em></span>}
          {condicoes.map((slug) => {
            const naFicha = ativas.find((x) => x.conditionId === slug || x.id === slug);
            const doColapso = slug === "morrendo" || slug === "delirando" || (slug === "inconsciente" && !!corpo && quedasDe(corpo).some((q) => q.marcador && q.seg >= 3));
            const tirar = editavel && !doColapso && (!c || naFicha)
              ? () => onMudar({ type: "condition_remove", conditionId: naFicha?.id ?? slug, tokenConditionSlug: slug }) : undefined;
            const nivel = corpo?.cond[slug] ?? 1, nome = slug === "inconsciente" && corpo ? nomeSemSentidos(corpo) : CONDICOES[slug]?.rotulo ?? slug;
            const max = corpo ? NIVEIS_DA_CONDICAO[slug] : undefined;
            const texto = textoDaCondicao(slug, nivel);
            return <Ficha key={slug} dica={texto && <DicaEmLinhas faz={texto.faz} sai={texto.sai} />} tirar={tirar} rotulo={`Tirar ${nome}${max ? ` ${nivel}` : ""}`}><IconeDaCondicao slug={slug} tam={13} />{nome}{max && <Degraus nivel={nivel} max={max} />}</Ficha>;
          })}
          {metade && <span className="ch"><HeartCrack size={13} strokeWidth={2} aria-hidden="true" />Metade dos PV ou menos</span>}
          {visibilidade.map((m) => <Ficha key={m} magica dica={EFEITO_VISIBILIDADE[m]}><IconeVisibilidade marca={m} size={13} strokeWidth={2} />{NOME_VISIBILIDADE[m]}</Ficha>)}
          {etiquetas.map((e) => <Ficha key={e.id} magica dica={e.sobre} tirar={editavel && e.tira ? () => onTirarEtiqueta(e) : undefined} rotulo={`Tirar ${e.nome}`}><IconeDaEtiqueta e={e} tam={13} />{e.nome}</Ficha>)}
          {ferimentos.map((f) => (editavel
            ? <button key={f.id} type="button" className="u ch fe" onClick={() => onTirarFerimento(f.id)} aria-label={`Tirar ${nomeDoFerimento(f)}`}><Bandage size={13} strokeWidth={2} aria-hidden="true" />{nomeDoFerimento(f)}<X size={11} strokeWidth={2.6} aria-hidden="true" /></button>
            : <span key={f.id} className="ch fe"><Bandage size={13} strokeWidth={2} aria-hidden="true" />{nomeDoFerimento(f)}</span>))}
          {efeitos.map((e) => {
            const nome = nomeDoEfeito(e), dura = duracaoDe(e, rodada), sintonia = sobreASintonia(e);
            return (
              <Ficha key={e.id} magica tirar={editavel ? () => onEncerrar(e) : undefined} rotulo={sintonia ? `Encerrar Sintonia, ${nome}` : `Encerrar ${nome}`}
                dica={sintonia ? <DicaEmLinhas titulo={sintonia.titulo} faz={sintonia.faz} sai={sintonia.fim} /> : [e.arma && nome, dura].filter(Boolean).join(" · ")}>
                <IconeDaMagia magia={e.magia} tam={14} traco={1.9} /><span className="nmg">{e.arma ? nome.replace(/\s*\([^)]*\)$/, "") : nome}</span>
              </Ficha>
            );
          })}
        </div>
      )}
    </div>
  );
}
