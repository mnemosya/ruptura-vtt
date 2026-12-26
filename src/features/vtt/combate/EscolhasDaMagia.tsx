"use client";

/** O que se escolhe antes de conjurar: igual no cartão de uma pessoa e no painel do mapa. */

import { Minus, Plus } from "lucide-react";
import { type MagiaDoCombate, BARREIRA, ESFERAS, niveisPossiveis, noNivel, textoDe } from "./magias";
import type { Preparo } from "./mira";
import { NOME_DO_SUBTIPO } from "./noAtaque";

export type MagiaDeQuem = MagiaDoCombate & { naVertente: number };
export interface ArmaDoAlvo { id: string; nome: string }

const textoDaEscolha = (m: MagiaDeQuem, x: Preparo, i: number) => {
  const e = m.escolhas?.[i];
  return textoDe((x.noObjeto && e?.noObjeto) || e?.texto || "", 0, { nivel: m.naVertente });
};

/** O que estas escolhas fazem, em frases curtas. */
export function textosDoPreparo(m: MagiaDeQuem, x: Preparo): string[] {
  const l = noNivel(m, x.nivel, x.esferas), t: string[] = [];
  if (m.slug === BARREIRA) t.push(x.forma === "domo" ? `Domo de ${l.domo} m de raio, com ${l.pd} PD.` : `Parede de até ${l.parede![0]} × ${l.parede![1]} m, com ${l.pd} PD.`);
  if (m.quantidade) t.push(m.quantidade.de === "pv" ? `Quem recebe recupera ${2 * x.quantidade} PV.` : `Quem recebe ganha ${x.quantidade} de Mana temporária.`);
  if (m.slug === ESFERAS) t.push(x.noObjeto ? `Mantém ${x.esferas} suspensas por 1 minuto.` : `Dispara 1 agora e mantém ${x.esferas - 1} suspensas por 1 minuto.`);
  if (l.carga) t.push(`Até ${l.carga}${l.metros ? `, por ${l.metros} m` : ""}. Alcance ${l.alcance} m.`);
  else if (l.raio) t.push(`Raio de ${l.raio} m. Alcance ${l.alcance} m.`);
  return t;
}

export function EscolhasDaMagia({ m, x, painel, armas, notados, max, carga, onMudar }: {
  /** A energia absorvida: de que tipo é. */ carga?: { subtipo: string | null } | null;
  /** Omissão: de quem o alvo pode deixar de saber. */ notados?: readonly ArmaDoAlvo[]; /** Até quanto dá para ceder. */ max?: number;
  m: MagiaDeQuem; x: Preparo; /** No painel, uma linha por grupo; no cartão, a lista aberta. */ painel?: boolean; armas?: readonly ArmaDoAlvo[]; onMudar: (x: Preparo) => void;
}) {
  const niveis = niveisPossiveis(m, m.naVertente), comEscolha = !!m.escolhas && (!x.noObjeto || !!m.escolhaNoObjeto || m.uso === "mapa");
  const grupo = (nome: string, itens: { nome: string; on: boolean; escolher: () => void }[]) => {
    const botoes = <div className={`seg${itens.length > 5 ? " q4" : ""}`} role="group" aria-label={nome}>{itens.map((i) => <button key={i.nome} type="button" className="u" aria-pressed={i.on} onClick={i.escolher}>{i.nome}</button>)}</div>;
    return painel ? <div key={nome} className="mog"><span className="rot2">{nome}</span>{botoes}</div> : <div key={nome} className="mgc"><span className="mh sgh">{nome}</span>{botoes}</div>;
  };
  const rotulo = m.rotulo ?? "Efeito", comTexto = comEscolha && m.escolhas!.some((e) => e.texto);
  const textos = [...(painel && comEscolha ? [textoDaEscolha(m, x, x.escolha)] : []), ...textosDoPreparo(m, x), textoDe(m.diga, 0, { nivel: m.naVertente })].filter(Boolean);
  return (
    <>
      {niveis.length > 1 && grupo("Nível", niveis.map((n) => ({ nome: String(n), on: x.nivel === n, escolher: () => onMudar({ ...x, nivel: n }) })))}
      {m.slug === ESFERAS && grupo("Esferas", [3, 4, 5, 6].map((n) => ({ nome: String(n), on: x.esferas === n, escolher: () => onMudar({ ...x, esferas: n }) })))}
      {m.slug === BARREIRA && grupo("Forma", (["parede", "domo"] as const).map((f) => ({ nome: f === "domo" ? "Domo" : "Parede", on: x.forma === f, escolher: () => onMudar({ ...x, forma: f }) })))}
      {!!armas?.length && !x.noObjeto && grupo("Arma", armas.map((a) => ({ nome: a.nome, on: (x.arma ?? armas[0].id) === a.id, escolher: () => onMudar({ ...x, arma: a.id }) })))}
      {comEscolha && (painel || !comTexto
        ? grupo(rotulo, m.escolhas!.map((e, i) => ({ nome: e.nome, on: x.escolha === i, escolher: () => onMudar({ ...x, escolha: i }) })))
        : (
          <div className="mgc" role="group" aria-label={rotulo}><span className="mh sgh">{rotulo}</span>
            {m.escolhas!.map((e, i) => (
              <button key={e.nome} type="button" className="u opl" aria-pressed={x.escolha === i} onClick={() => onMudar({ ...x, escolha: i })}><b>{e.nome}</b><small>{textoDaEscolha(m, x, i)}</small></button>
            ))}
          </div>
        ))}
      {m.emVolta && grupo("Centro", [false, true].map((v) => ({ nome: v ? "Em você" : "Num ponto", on: x.emVolta === v, escolher: () => onMudar({ ...x, emVolta: v }) })))}
      {!!notados?.length && grupo("Quem deixa de ser notado", notados.map((a) => ({ nome: a.nome, on: (x.quem ?? notados[0].id) === a.id, escolher: () => onMudar({ ...x, quem: a.id }) })))}
      {carga && m.vertente === "energetica" && m.pa > 0 && grupo("Carga absorvida", [
        { nome: "Guardar", on: !x.carga, escolher: () => onMudar({ ...x, carga: null }) }, { nome: "–1 PA", on: x.carga === "pa", escolher: () => onMudar({ ...x, carga: "pa" }) },
        ...(m.ataque && carga.subtipo ? [{ nome: `Dano ${NOME_DO_SUBTIPO[carga.subtipo]}`, on: x.carga === "tipo", escolher: () => onMudar({ ...x, carga: "tipo" }) }] : []),
      ])}
      {m.quantidade && (
        <div className="ajm qtm"><span>{m.quantidade.nome}</span><span className="stp">
          <button type="button" className="u" aria-label="Diminuir" onClick={() => onMudar({ ...x, quantidade: Math.max(1, x.quantidade - 1) })}><Minus size={14} strokeWidth={2.2} /></button><b>{x.quantidade}</b>
          <button type="button" className="u" aria-label="Aumentar" onClick={() => onMudar({ ...x, quantidade: Math.max(1, Math.min(max ?? 999, x.quantidade + 1)) })}><Plus size={14} strokeWidth={2.2} /></button></span></div>
      )}
      {(m.sensor || (m.contraTecnomagia && x.noObjeto)) && grupo(m.protecao?.nome ?? (m.sensor ? "Sensor" : "Aparelho"), [false, true].map((p) => ({ nome: m.protecao?.opcoes[p ? 1 : 0] ?? (p ? "Protegido" : "Sem proteção"), on: x.protegido === p, escolher: () => onMudar({ ...x, protegido: p }) })))}
      {textos.length > 0 && (painel ? <p className="mot">{textos.join(" ")}</p> : <p className="ntc">{textos.join(" ")}</p>)}
    </>
  );
}
