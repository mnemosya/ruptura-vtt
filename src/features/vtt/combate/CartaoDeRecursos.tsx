"use client";

/**
 * O cartão de recursos, no canto de cima. Clicar no número abre um
 * campo: aceita o valor novo ou uma conta ("-4", "+2").
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Bandage, HeartCrack, Minus, Plus, X } from "lucide-react";
import { type Etiqueta, IconeDaEtiqueta } from "./etiquetas";
import { limiteSobrecarga } from "@/lib/character";
import { subscribeToCharacterRealtime } from "@/lib/realtime/tableRealtime";
import type { HudMutationInput, HudResourceId, SelectedTokenHudData } from "@/lib/vtt/hudTypes";
import { mutateSelectedTokenHudAction, readSelectedTokenHudAction } from "../acoes/hudActions";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { MarcadorNoCartao } from "./Colapso";
import { type EstadoDoCorpo, nomeDoFerimento } from "./estado";
import { type Efeito, duracaoDe, nomeDoEfeito } from "./efeitos";
import { EFEITO_VISIBILIDADE, NOME_VISIBILIDADE } from "@/lib/vtt/visibilidade";
import { IconeVisibilidade } from "../shell/VisibilidadeToken";
import { IconeDaCondicao, IconeDaMagia } from "./icones";
import { corDoLado, estiloVar, fundo } from "./pecas";

/** Recursos de um token, em dia com a ficha; escreve em fila para dois cliques rápidos somarem. `guardar`: quem já foi lido volta na hora, e a releitura corrige. */
export function useRecursosDoToken(campaignId: string, tokenId: string | null, revisao: number, onErro: (e: string) => void, guardar = false) {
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

function Numero({ id, atual, max, editavel, onMudar }: { id: HudResourceId; atual: number; max: number; editavel: boolean; onMudar: (v: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  const confirmar = () => {
    const v = texto === null ? null : lerValor(texto, atual);
    setTexto(null);
    if (v !== null && v !== atual) onMudar(Math.min(max, v));
  };
  return (
    <span className="nu">
      <span className="ro">{NOME[id]}</span>
      {texto !== null ? (
        <input className="vl" autoFocus value={texto} inputMode="numeric" aria-label={NOME[id]} style={{ width: `${Math.max(2, texto.length)}ch` }}
          onFocus={(e) => e.currentTarget.select()} onChange={(e) => setTexto(e.target.value)} onBlur={confirmar}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") confirmar(); if (e.key === "Escape") setTexto(null); }} />
      ) : (
        <button type="button" className="u vl" disabled={!editavel} aria-label={`${NOME[id]}: ${atual} de ${max}`} onClick={() => setTexto(String(atual))}>{atual}</button>
      )}
      <span className="mx">/{max}</span>
      {editavel && texto === null && (
        <>
          <button type="button" className="u pmb me" aria-label={`Tirar 1 de ${NOME[id]}`} onClick={() => onMudar(atual - 1)}><Minus size={12} strokeWidth={3} /></button>
          <button type="button" className="u pmb ma" aria-label={`Somar 1 a ${NOME[id]}`} disabled={atual >= max} onClick={() => onMudar(atual + 1)}><Plus size={12} strokeWidth={3} /></button>
        </>
      )}
    </span>
  );
}

export function CartaoDeRecursos({ token, dados, corpo, etiquetas, onTirarEtiqueta, efeitos, rodada, onSegmento, onTirarFerimento, onEncerrar, onMudar, onAbrirFicha, onAquecerFicha }: {
  /** Sem ela, o retrato e o nome são só leitura. */ onAbrirFicha?: () => void; onAquecerFicha?: () => void;
  corpo: EstadoDoCorpo | null; /** Turno preparado, Postura, Oculto, Mira… */ etiquetas: readonly Etiqueta[]; onTirarEtiqueta: (e: Etiqueta) => void; onSegmento: (seg: number) => void; onTirarFerimento: (id: string) => void;
  token: TokenApresentacao; dados: SelectedTokenHudData; /** Magias que valem nele. */ efeitos: readonly Efeito[]; rodada: number; onEncerrar: (e: Efeito) => void; onMudar: (m: HudMutationInput) => void;
}) {
  const editavel = dados.canControl;
  const c = dados.character;
  const usada = c?.sobrecarga_usada_dia ?? 0;
  const limite = c ? limiteSobrecarga(c) : 0;
  const recurso = (id: HudResourceId) => {
    const r = dados.resources[id];
    if (!r || r.max <= 0) return null;
    const parte = { width: `${Math.max(0, Math.min(100, (r.atual / r.max) * 100))}%` };
    const barra = <><i className="g" style={parte} /><i className="w" style={parte} /></>;
    const numero = <Numero id={id} atual={r.atual} max={r.max} editavel={editavel} onMudar={(value) => onMudar({ type: "resource", resource: id, value })} />;
    return id === "pv"
      ? <div className="z pv">{numero}<span className="br">{barra}</span></div>
      : <div className={`z ${id}`}><span className="f">{barra}</span>{numero}</div>;
  };
  const queda = corpo?.queda ?? null, ferimentos = corpo?.ferimentos ?? [];
  const quem = (
    <>
      <span className={token.retrato ? "ros" : "ros x"}>
        <span style={token.retrato ? fundo(token.retrato) : undefined} />
        {!token.retrato && <b>{token.sigla}</b>}
      </span>
      <b className="no">{token.nome}</b>
    </>
  );
  const ativas = (c?.condicoes_ativas ?? []).filter((x) => x.ativa !== false), visibilidade = token.visibilidade ?? [], metade = token.pvMetade === true;
  return (
    <div className={`cr ra so${queda ? " caiu" : ""}`} role="group" aria-label={`Recursos de ${token.nome}`} data-testid="combate-recursos" style={estiloVar({ "--k": corDoLado(token.lado) })}>
      {recurso("pv")}
      {onAbrirFicha
        ? <button type="button" className="u qm" aria-label={`Abrir a ficha de ${token.nome}`} data-testid="combate-abrir-ficha" onPointerEnter={onAquecerFicha} onFocus={onAquecerFicha} onClick={onAbrirFicha}>{quem}</button>
        : quem}
      <div className="dz">{recurso("pe")}{recurso("mana")}</div>
      {c && (
        <div className="z sob" aria-label={`Sobrecarga: ${usada} de ${limite}`}>
          <span className="ls3">
            {Array.from({ length: Math.max(limite, usada) }, (_, i) => <span key={i} className={`ce1${i < usada ? " c" : ""}${i >= limite ? " x" : ""}`} />)}
          </span>
          <span className="bl3">Sobrecarga: {usada} de {limite}</span>
        </div>
      )}
      {(visibilidade.length + Number(metade) + token.condicoes.length + efeitos.length + ferimentos.length + etiquetas.length > 0 || queda) && (
        <div className="chs">
          {queda && <MarcadorNoCartao q={queda} onMudar={editavel ? onSegmento : undefined} />}
          {token.condicoes.map((slug: CondicaoSlug) => {
            const naFicha = ativas.find((x) => x.conditionId === slug || x.id === slug);
            const tirar = editavel && (!c || naFicha)
              ? () => onMudar({ type: "condition_remove", conditionId: naFicha?.id ?? slug, tokenConditionSlug: slug }) : undefined;
            const nivel = corpo?.cond[slug] ?? 1, nome = `${CONDICOES[slug]?.rotulo ?? slug}${nivel > 1 ? ` ${nivel}` : ""}`;
            return tirar
              ? <button key={slug} type="button" className="u ch" onClick={tirar} aria-label={`Tirar ${nome}`}><IconeDaCondicao slug={slug} tam={13} />{nome}<X size={11} strokeWidth={2.6} aria-hidden="true" /></button>
              : <span key={slug} className="ch"><IconeDaCondicao slug={slug} tam={13} />{nome}</span>;
          })}
          {metade && <span className="ch"><HeartCrack size={13} strokeWidth={2} aria-hidden="true" />Metade dos PV ou menos</span>}
          {visibilidade.map((m) => <span key={m} className="ch mg"><IconeVisibilidade marca={m} size={13} strokeWidth={2} />{NOME_VISIBILIDADE[m]}<span className="bal">{EFEITO_VISIBILIDADE[m]}</span></span>)}
          {etiquetas.map((e) => {
            const dentro = <><IconeDaEtiqueta e={e} tam={13} />{e.nome}{e.sobre && <span className="bal">{e.sobre}</span>}</>;
            return editavel && e.tira
              ? <button key={e.id} type="button" className="u ch mg" onClick={() => onTirarEtiqueta(e)} aria-label={`Tirar ${e.nome}`}>{dentro}<X size={11} strokeWidth={2.6} aria-hidden="true" /></button>
              : <span key={e.id} className="ch mg">{dentro}</span>;
          })}
          {ferimentos.map((f) => (editavel
            ? <button key={f.id} type="button" className="u ch fe" onClick={() => onTirarFerimento(f.id)} aria-label={`Tirar ${nomeDoFerimento(f)}`}><Bandage size={13} strokeWidth={2} aria-hidden="true" />{nomeDoFerimento(f)}<X size={11} strokeWidth={2.6} aria-hidden="true" /></button>
            : <span key={f.id} className="ch fe"><Bandage size={13} strokeWidth={2} aria-hidden="true" />{nomeDoFerimento(f)}</span>))}
          {efeitos.map((e) => {
            const nome = nomeDoEfeito(e), dura = duracaoDe(e, rodada), dentro = <><IconeDaMagia magia={e.magia} tam={14} traco={1.9} /><span className="nmg">{e.arma ? nome.replace(/\s*\([^)]*\)$/, "") : nome}</span>{editavel && <X size={11} strokeWidth={2.6} aria-hidden="true" />}{(dura || e.arma) && <span className="bal">{[e.arma && nome, dura].filter(Boolean).join(" · ")}</span>}</>;
            return editavel ? <button key={e.id} type="button" className="u ch mg" onClick={() => onEncerrar(e)} aria-label={`Encerrar ${nome}`}>{dentro}</button> : <span key={e.id} className="ch mg">{dentro}</span>;
          })}
        </div>
      )}
    </div>
  );
}
