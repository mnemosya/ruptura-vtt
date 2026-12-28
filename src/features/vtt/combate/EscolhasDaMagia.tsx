"use client";

/** O que se escolhe antes de conjurar: igual no cartão de uma pessoa e no painel do mapa. */

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { Objeto } from "./arsenal";
import { IconeDaOpcao } from "./icones";
import { type MagiaDoCombate, BARREIRA, ESFERAS, niveisPossiveis, noNivel, textoDe } from "./magias";
import type { Preparo } from "./mira";
import { SurtosDaMagia } from "./SurtosDaMagia";
import type { Character } from "@/lib/character";
import { NOME_DO_SUBTIPO } from "./noAtaque";

export type MagiaDeQuem = MagiaDoCombate & { naVertente: number };
export interface ArmaDoAlvo { id: string; nome: string }

const textoDaEscolha = (m: MagiaDeQuem, x: Preparo, i: number, noItem = false) => {
  const e = m.escolhas?.[i];
  return textoDe((noItem && (e?.noItem ?? e?.noObjeto)) || (x.noObjeto && e?.noObjeto) || e?.texto || "", 0, { nivel: m.naVertente });
};

/** O que estas escolhas fazem, em frases curtas. */
export function textosDoPreparo(m: MagiaDeQuem, x: Preparo): string[] {
  const l = noNivel(m, x.nivel, x.esferas), t: string[] = [];
  if (m.slug === BARREIRA) t.push(x.forma === "domo" ? `Domo de ${l.domo} m de raio, com ${l.pd} PD. Alcance ${l.alcance} m.` : `Parede de até ${l.parede![0]} × ${l.parede![1]} m, com ${l.pd} PD. Alcance ${l.alcance} m.`);
  if (m.quantidade) t.push(m.quantidade.de === "pv" ? `Quem recebe recupera ${2 * x.quantidade} PV.` : `Quem recebe ganha ${x.quantidade} de Mana temporária.`);
  if (m.slug === ESFERAS) t.push(x.noObjeto ? `Mantém ${x.esferas} suspensas por 1 minuto. Cada disparo custa 1 PA.` : `Dispara 1 agora e mantém ${x.esferas - 1} suspensas por 1 minuto. Cada disparo depois custa 1 PA.`);
  if (l.carga) t.push(`Até ${l.carga}${l.metros ? `, por ${l.metros} m` : ""}. Alcance ${l.alcance} m.`);
  else if (l.raio) t.push(`Raio de ${l.raio} m. Alcance ${l.alcance} m.`);
  return t;
}

export function EscolhasDaMagia({ m, x, painel, armas, notados, focos, max, carga, ficha, livre, onMudar }: {
  /** De quem conjura: com ela aparecem os Surtos. */ ficha?: Character | null; /** Agir não custa PA. */ livre?: boolean;
  /** A energia absorvida: de que tipo é. */ carga?: { subtipo: string | null } | null;
  /** Omissão: de quem o alvo pode deixar de saber. */ notados?: readonly ArmaDoAlvo[]; /** Túnel: quem pode ser o foco. */ focos?: readonly ArmaDoAlvo[]; /** Até quanto dá para ceder. */ max?: number;
  m: MagiaDeQuem; x: Preparo; /** No painel, uma linha por grupo; no cartão, a lista aberta. */ painel?: boolean; /** No que a magia pega, com o lugar de cada um. */ armas?: readonly Objeto[]; onMudar: (x: Preparo) => void;
}) {
  const niveis = niveisPossiveis(m, m.naVertente), comEscolha = !!m.escolhas && (!x.noObjeto || !!m.escolhaNoObjeto || m.uso === "mapa");
  /** O ponteiro em cima de um nível já conta o que ele faz, sem escolher. */
  const [previa, setPrevia] = useState<Partial<Preparo> | null>(null), visto = previa ? { ...x, ...previa } : x;
  /** `muda` é o que a opção troca: com ela, a opção mostra a Mana e a prévia. */
  const grupo = (nome: string, itens: { nome: string; on: boolean; escolher: () => void; muda?: Partial<Preparo> }[], /** Nomes de gente: quebra a linha em vez de apertar. */ nomes = false) => {
    const botoes = <div className={`seg${nomes ? " ln" : itens.length > 5 ? " q4" : ""}`} role="group" aria-label={nome}>{itens.map((i) => {
      const ver = i.muda && (() => setPrevia(i.muda!)), largar = i.muda && (() => setPrevia(null)), mana = i.muda && noNivel(m, i.muda.nivel ?? x.nivel, i.muda.esferas ?? x.esferas).mana;
      return <button key={i.nome} type="button" className={i.muda ? "u cmn" : "u"} aria-pressed={i.on} onClick={i.escolher} onMouseEnter={ver} onMouseLeave={largar} onFocus={ver} onBlur={largar}>{i.nome}{mana !== undefined && <small>{mana} Mana</small>}</button>;
    })}</div>;
    return painel ? <div key={nome} className="mog"><span className="rot2">{nome}</span>{botoes}</div> : <div key={nome} className="mgc"><span className="mh sgh">{nome}</span>{botoes}</div>;
  };
  const escolhido = armas?.find((a) => a.id === x.arma) ?? armas?.[0], noItem = !!escolhido && !escolhido.atinge;
  const rotulo = m.rotulo ?? "Efeito", comTexto = comEscolha && m.escolhas!.some((e) => e.texto);
  const textos = [...(painel && comEscolha ? [textoDaEscolha(m, x, x.escolha)] : []), ...textosDoPreparo(m, visto), m.foco && x.quem ? `Só presta atenção em ${focos?.find((a) => a.id === x.quem)?.nome ?? "quem você escolheu"}.` : textoDe(m.diga, 0, { nivel: m.naVertente })].filter(Boolean);
  return (
    <>
      {niveis.length > 1 && grupo("Nível", niveis.map((n) => ({ nome: String(n), on: x.nivel === n, muda: { nivel: n }, escolher: () => onMudar({ ...x, nivel: n }) })))}
      {m.slug === ESFERAS && grupo("Esferas", [3, 4, 5, 6].map((n) => ({ nome: String(n), on: x.esferas === n, muda: { esferas: n }, escolher: () => onMudar({ ...x, esferas: n }) })))}
      {m.slug === BARREIRA && grupo("Forma", (["parede", "domo"] as const).map((f) => ({ nome: f === "domo" ? "Domo" : "Parede", on: x.forma === f, escolher: () => onMudar({ ...x, forma: f }) })))}
      {!!armas?.length && !x.noObjeto && (
        <div className="mgc" role="group" aria-label="Objeto"><span className="mh sgh">Objeto</span>
          <div className="obl">
            {armas.map((a) => (
              <button key={a.id} type="button" className="u obj" aria-pressed={escolhido?.id === a.id} onClick={() => onMudar({ ...x, arma: a.id })} data-testid={`combate-objeto-${a.id}`}>
                <span className="ibx"><IconeDaOpcao o={a} tam={19} tamArma={21} traco={1.6} /></span>
                <span className="obn"><b>{a.nome}</b><small className={a.naMao ? "mao" : undefined}>{a.onde}{a.quantidade > 1 ? ` · ${a.quantidade} un.` : ""}</small></span>
              </button>
            ))}
          </div>
        </div>
      )}
      {comEscolha && (painel || !comTexto
        ? grupo(rotulo, m.escolhas!.map((e, i) => ({ nome: e.nome, on: x.escolha === i, escolher: () => onMudar({ ...x, escolha: i }) })))
        : (
          <div className="mgc" role="group" aria-label={rotulo}><span className="mh sgh">{rotulo}</span>
            {m.escolhas!.map((e, i) => (
              <button key={e.nome} type="button" className="u opl" aria-pressed={x.escolha === i} onClick={() => onMudar({ ...x, escolha: i })}><b>{e.nome}</b><small>{textoDaEscolha(m, x, i, noItem)}</small></button>
            ))}
          </div>
        ))}
      {m.emVolta && grupo("Centro", [false, true].map((v) => ({ nome: v ? "Em você" : "Num ponto", on: x.emVolta === v, escolher: () => onMudar({ ...x, emVolta: v }) })))}
      {!!notados?.length && grupo("Quem deixa de ser notado", notados.map((a) => ({ nome: a.nome, on: (x.quem ?? notados[0].id) === a.id, escolher: () => onMudar({ ...x, quem: a.id }) })))}
      {!!focos?.length && grupo("Foco", [{ nome: "Outra coisa", on: !x.quem, escolher: () => onMudar({ ...x, quem: null }) }, ...focos.map((a) => ({ nome: a.nome, on: x.quem === a.id, escolher: () => onMudar({ ...x, quem: a.id }) }))], true)}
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
      <SurtosDaMagia m={m} x={x} ficha={ficha} livre={livre} painel={painel} onMudar={onMudar} />
      {textos.length > 0 && (painel ? <p className="mot">{textos.join(" ")}</p> : <p className="ntc">{textos.join(" ")}</p>)}
    </>
  );
}
