"use client";

/**
 * O cartão de recursos, no canto de cima. Clicar no número abre um
 * campo: aceita o valor novo ou uma conta ("-4", "+2").
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { limiteSobrecarga } from "@/lib/character";
import { subscribeToCharacterRealtime } from "@/lib/realtime/tableRealtime";
import type { HudMutationInput, HudResourceId, SelectedTokenHudData } from "@/lib/vtt/hudTypes";
import { mutateSelectedTokenHudAction, readSelectedTokenHudAction } from "../acoes/hudActions";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { corDoLado, estiloVar, fundo } from "./pecas";

/** Recursos de um token, em dia com a ficha; escreve em fila para dois cliques rápidos somarem. */
export function useRecursosDoToken(campaignId: string, tokenId: string | null, revisao: number, onErro: (e: string) => void) {
  const [dados, setDados] = useState<SelectedTokenHudData | null>(null);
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

  const characterId = dados?.tokenId === tokenId ? dados?.characterId ?? null : null;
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
      setDados((d) => (d && d.tokenId === id && d.resources[mutation.resource]
        ? { ...d, resources: { ...d.resources, [mutation.resource]: { ...d.resources[mutation.resource]!, atual: mutation.value } } } : d));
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

  return { dados: dados?.tokenId === tokenId ? dados : null, mudar };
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

export function CartaoDeRecursos({ token, dados, onMudar }: { token: TokenApresentacao; dados: SelectedTokenHudData; onMudar: (m: HudMutationInput) => void }) {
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
  const ativas = (c?.condicoes_ativas ?? []).filter((x) => x.ativa !== false);
  return (
    <div className="cr ra" role="group" aria-label={`Recursos de ${token.nome}`} data-testid="combate-recursos" style={estiloVar({ "--k": corDoLado(token.lado) })}>
      {recurso("pv")}
      <span className={token.retrato ? "ros" : "ros x"}>
        <span style={token.retrato ? fundo(token.retrato) : undefined} />
        {!token.retrato && <b>{token.sigla}</b>}
      </span>
      <b className="no">{token.nome}</b>
      <div className="dz">{recurso("pe")}{recurso("mana")}</div>
      {c && (
        <div className="z sob" aria-label={`Sobrecarga: ${usada} de ${limite}`}>
          <span className="ls3">
            {Array.from({ length: Math.max(limite, usada) }, (_, i) => <span key={i} className={`ce1${i < usada ? " c" : ""}${i >= limite ? " x" : ""}`} />)}
          </span>
          <span className="bl3">Sobrecarga: {usada} de {limite}</span>
        </div>
      )}
      {token.condicoes.length > 0 && (
        <div className="chs">
          {token.condicoes.map((slug: CondicaoSlug) => {
            const naFicha = ativas.find((x) => x.conditionId === slug || x.id === slug);
            const tirar = editavel && (!c || naFicha)
              ? () => onMudar({ type: "condition_remove", conditionId: naFicha?.id ?? slug, tokenConditionSlug: slug }) : undefined;
            const nome = CONDICOES[slug]?.rotulo ?? slug;
            return tirar
              ? <button key={slug} type="button" className="u ch" onClick={tirar} aria-label={`Tirar ${nome}`}><span aria-hidden="true">{CONDICOES[slug]?.glifo}</span>{nome}<X size={11} strokeWidth={2.6} aria-hidden="true" /></button>
              : <span key={slug} className="ch"><span aria-hidden="true">{CONDICOES[slug]?.glifo}</span>{nome}</span>;
          })}
        </div>
      )}
    </div>
  );
}
