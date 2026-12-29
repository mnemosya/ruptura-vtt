"use client";

/** O que se escolhe antes de conjurar: na faixa, o que muda a mira; no cartão, o resto. */

import { type ReactNode, useState } from "react";
import { Minus, Plus, RotateCcw, RotateCw } from "lucide-react";
import type { Objeto } from "./arsenal";
import { IconeDaOpcao } from "./icones";
import { type MagiaDoCombate, BARREIRA, ESFERAS, niveisPossiveis, noNivel, textoDe } from "./magias";
import { type Preparo, PASSO_DO_GIRO, gira } from "./mira";
import { SurtosDaMagia } from "./SurtosDaMagia";
import type { Character } from "@/lib/character";
import { NOME_DO_SUBTIPO } from "./noAtaque";

export type MagiaDeQuem = MagiaDoCombate & { naVertente: number };
export interface ArmaDoAlvo { id: string; nome: string }
interface Item { nome: string; on: boolean; escolher: () => void; mana?: number; /** O ponteiro em cima já conta o que ela faz, sem escolher. */ ver?: () => void; largar?: () => void }

const textoDaEscolha = (m: MagiaDeQuem, x: Preparo, i: number, noItem = false) => {
  const e = m.escolhas?.[i];
  return textoDe((noItem && (e?.noItem ?? e?.noObjeto)) || (x.noObjeto && e?.noObjeto) || e?.texto || "", 0, { nivel: m.naVertente });
};

/** O que estas escolhas fazem, em frases curtas. `naMira`: distância e raio já estão no topo do cartão. */
function textosDoPreparo(m: MagiaDeQuem, x: Preparo, naMira: boolean): string[] {
  const l = noNivel(m, x.nivel, x.esferas), t: string[] = [], alcance = naMira ? "" : ` Alcance ${l.alcance} m.`;
  if (m.slug === BARREIRA) t.push(`${x.forma === "domo" ? `Domo de ${l.domo} m de raio` : `Parede de até ${l.parede![0]} × ${l.parede![1]} m`}, com ${l.pd} PD.${alcance}`);
  if (m.quantidade) t.push(m.quantidade.de === "pv" ? `Quem recebe recupera ${2 * x.quantidade} PV.` : `Quem recebe ganha ${x.quantidade} de Mana temporária.`);
  if (m.slug === ESFERAS) t.push(x.noObjeto ? `Mantém ${x.esferas} suspensas por 1 minuto. Cada disparo custa 1 PA.` : `Dispara 1 agora e mantém ${x.esferas - 1} suspensas por 1 minuto. Cada disparo depois custa 1 PA.`);
  if (l.carga) t.push(`Até ${l.carga}${l.metros ? `, por ${l.metros} m` : ""}.${alcance}`);
  return t;
}

const Segmento = ({ nome, itens, classe = "" }: { nome: string; itens: Item[]; classe?: string }) => (
  <div className={`seg${classe}`} role="group" aria-label={nome}>
    {itens.map((i) => <button key={i.nome} type="button" className={i.mana === undefined ? "u" : "u cmn"} aria-pressed={i.on} onClick={i.escolher} onMouseEnter={i.ver} onMouseLeave={i.largar} onFocus={i.ver} onBlur={i.largar}>{i.nome}{i.mana !== undefined && <small>{i.mana} Mana</small>}</button>)}
  </div>
);
/** Quantas opções por linha: nome comprido pede três, muitos nomes curtos cabem em quatro. */
const colunas = (nomes: readonly string[]) => (nomes.length === 3 || nomes.length === 5 ? 3 : nomes.length < 5 ? 2 : nomes.some((n) => n.length > 8) ? 3 : 4);
const Grade = ({ nome, itens, gente }: { nome: string; itens: Item[]; /** Nomes de gente, de qualquer tamanho. */ gente?: boolean }) => (
  <div className={`gde c${gente ? 2 : colunas(itens.map((i) => i.nome))}`} role="group" aria-label={nome}>
    {itens.map((i, k) => <button key={`${k}${i.nome}`} type="button" className="u" aria-pressed={i.on} onClick={i.escolher}><span>{i.nome}</span></button>)}
  </div>
);
const Grupo = ({ nome, children }: { nome: string; children: ReactNode }) => <div className="mgc"><span className="mh sgh">{nome}</span>{children}</div>;

const niveisDe = (m: MagiaDeQuem, x: Preparo, onMudar: (x: Preparo) => void): Item[] =>
  niveisPossiveis(m, m.naVertente).map((n) => ({ nome: String(n), on: x.nivel === n, mana: noNivel(m, n, x.esferas).mana, escolher: () => onMudar({ ...x, nivel: n }) }));

/** Na faixa, enquanto se mira: nível, forma, centro e giro. A prévia no mapa acompanha. */
export function EscolhasDaMira({ m, x, onMudar, onGirar }: { m: MagiaDeQuem; x: Preparo; onMudar: (x: Preparo) => void; onGirar: (graus: number) => void }) {
  const niveis = niveisDe(m, x, onMudar);
  const grupos: { nome: string; corpo: ReactNode }[] = [
    ...(niveis.length > 1 ? [{ nome: "Nível", corpo: <Segmento nome="Nível" itens={niveis} /> }] : []),
    ...(m.slug === BARREIRA ? [{ nome: "Forma", corpo: <Segmento nome="Forma" itens={(["parede", "domo"] as const).map((f) => ({ nome: f === "domo" ? "Domo" : "Parede", on: x.forma === f, escolher: () => onMudar({ ...x, forma: f }) }))} /> }] : []),
    ...(m.emVolta ? [{ nome: "Centro", corpo: <Segmento nome="Centro" itens={[false, true].map((v) => ({ nome: v ? "Em você" : "Num ponto", on: x.emVolta === v, escolher: () => onMudar({ ...x, emVolta: v }) }))} /> }] : []),
    // A Leitura pede um dispositivo; a Varredura dispensa a mira.
    ...(m.onde === "sonda" ? [{ nome: "Efeito", corpo: <Segmento nome="Efeito" itens={m.escolhas!.map((e, i) => ({ nome: e.nome, on: x.escolha === i, escolher: () => onMudar({ ...x, escolha: i }) }))} /> }] : []),
    // Só a parede e o cone nascem com direção; nas outras magias a forma se escolhe no cartão, e a roda gira.
    ...(gira(m, x) && !m.muro ? [{ nome: "Girar", corpo: (
      <div className="seg gi" role="group" aria-label="Girar">
        <button type="button" className="u" aria-label="Girar para a esquerda" onClick={() => onGirar(-PASSO_DO_GIRO)}><RotateCcw size={15} strokeWidth={2} aria-hidden="true" /></button>
        <button type="button" className="u" aria-label="Girar para a direita" onClick={() => onGirar(PASSO_DO_GIRO)}><RotateCw size={15} strokeWidth={2} aria-hidden="true" /></button>
      </div>
    ) }] : []),
  ];
  return <>{grupos.map((g) => <span key={g.nome} className="gpm"><span className="rot2">{g.nome}</span>{g.corpo}</span>)}</>;
}

export function EscolhasDaMagia({ m, x, naMira = false, noAtaque, armas, notados, focos, fontes, max, carga, ficha, livre, onMudar }: {
  /** De quem conjura: com ela aparecem os Surtos. */ ficha?: Character | null; /** Agir não custa PA. */ livre?: boolean;
  /** A energia absorvida: de que tipo é. */ carga?: { subtipo: string | null } | null;
  /** Omissão: de quem o alvo pode deixar de saber. */ notados?: readonly ArmaDoAlvo[]; /** Túnel: quem pode ser o foco. */ focos?: readonly ArmaDoAlvo[]; /** Manada: quem pode ser a fonte. */ fontes?: readonly { id: string; nome: string }[]; /** Até quanto dá para ceder. */ max?: number;
  m: MagiaDeQuem; x: Preparo; /** Nível, forma e centro já foram escolhidos na faixa. */ naMira?: boolean; /** Dentro do cartão de ataque: a Rajada. */ noAtaque?: boolean;
  /** No que a magia pega, com o lugar de cada um. */ armas?: readonly Objeto[]; onMudar: (x: Preparo) => void;
}) {
  const niveis = naMira ? [] : niveisDe(m, x, onMudar), comEscolha = !!m.escolhas && (!x.noObjeto || !!m.escolhaNoObjeto || m.uso === "mapa");
  const [previa, setPrevia] = useState<Partial<Preparo> | null>(null), visto = previa ? { ...x, ...previa } : x;
  const espia = (muda: Partial<Preparo>) => ({ ver: () => setPrevia(muda), largar: () => setPrevia(null) });
  const escolhido = armas?.find((a) => a.id === x.arma) ?? armas?.[0], noItem = !!escolhido && !escolhido.atinge;
  const opcoes = comEscolha ? m.escolhas! : [], rotulo = m.rotulo ?? "Efeito", comTexto = opcoes.some((e) => e.texto), lista = comTexto && (noAtaque || opcoes.length < 6);
  const dito = m.diga ?? (x.noObjeto && !m.niveis ? m.noObjeto?.efeito : m.uso === "mapa" && !m.escolhas && m.slug !== BARREIRA ? m.resumo ?? m.efeito : "");
  const textos = [comTexto && !lista ? textoDaEscolha(m, x, x.escolha) : "", ...textosDoPreparo(m, visto, naMira),
    m.foco && x.quem ? `Só presta atenção em ${focos?.find((a) => a.id === x.quem)?.nome ?? "quem você escolheu"}.` : textoDe(dito, 0, { nivel: m.naVertente })].filter(Boolean);
  const grade = (nome: string, itens: Item[], gente = false) => <Grupo nome={nome}><Grade nome={nome} itens={itens} gente={gente} /></Grupo>;
  const cargas: Item[] = carga && m.vertente === "energetica" && m.pa > 0 ? [
    { nome: "Guardar", on: !x.carga, escolher: () => onMudar({ ...x, carga: null }) }, { nome: "–1 PA", on: x.carga === "pa", escolher: () => onMudar({ ...x, carga: "pa" }) },
    ...(m.ataque && carga.subtipo ? [{ nome: `Dano ${NOME_DO_SUBTIPO[carga.subtipo]}`, on: x.carga === "tipo", escolher: () => onMudar({ ...x, carga: "tipo" }) }] : []),
  ] : [];
  return (
    <>
      {niveis.length > 1 && <Grupo nome="Nível"><Segmento nome="Nível" itens={niveis.map((i) => ({ ...i, ...espia({ nivel: Number(i.nome) }) }))} /></Grupo>}
      {m.slug === ESFERAS && <Grupo nome="Esferas"><Segmento nome="Esferas" itens={[3, 4, 5, 6].map((n) => ({ nome: String(n), on: x.esferas === n, mana: noNivel(m, x.nivel, n).mana, ...espia({ esferas: n }), escolher: () => onMudar({ ...x, esferas: n }) }))} /></Grupo>}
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
      {opcoes.length > 0 && !lista && grade(rotulo, opcoes.map((e, i) => ({ nome: e.nome, on: x.escolha === i, escolher: () => onMudar({ ...x, escolha: i }) })))}
      {lista && (
        <div className="mgc" role="group" aria-label={rotulo}><span className="mh sgh">{rotulo}</span>
          <div className={noAtaque ? "mgc" : "ol"}>
            {opcoes.map((e, i) => (
              <button key={e.nome} type="button" className="u opl" aria-pressed={x.escolha === i} onClick={() => onMudar({ ...x, escolha: i })}><b>{e.nome}</b><small>{textoDaEscolha(m, x, i, noItem)}</small></button>
            ))}
          </div>
        </div>
      )}
      {!!notados?.length && grade("Quem deixa de ser notado", notados.map((a) => ({ nome: a.nome, on: (x.quem ?? notados[0].id) === a.id, escolher: () => onMudar({ ...x, quem: a.id }) })), true)}
      {!!fontes?.length && grade("Fonte", fontes.map((a) => ({ nome: a.nome, on: (fontes.some((q) => q.id === x.quem) ? x.quem : fontes[0].id) === a.id, escolher: () => onMudar({ ...x, quem: a.id }) })), true)}
      {!!focos?.length && grade("Foco", [{ nome: "Outra coisa", on: !x.quem, escolher: () => onMudar({ ...x, quem: null }) }, ...focos.map((a) => ({ nome: a.nome, on: x.quem === a.id, escolher: () => onMudar({ ...x, quem: a.id }) }))], true)}
      {cargas.length > 0 && (noAtaque ? <Grupo nome="Carga absorvida"><Segmento nome="Carga absorvida" itens={cargas} /></Grupo> : grade("Carga absorvida", cargas))}
      {m.quantidade && (
        <div className="ajm qtm"><span>{m.quantidade.nome}</span><span className="stp">
          <button type="button" className="u" aria-label="Diminuir" onClick={() => onMudar({ ...x, quantidade: Math.max(1, x.quantidade - 1) })}><Minus size={14} strokeWidth={2.2} /></button><b>{x.quantidade}</b>
          <button type="button" className="u" aria-label="Aumentar" onClick={() => onMudar({ ...x, quantidade: Math.max(1, Math.min(max ?? 999, x.quantidade + 1)) })}><Plus size={14} strokeWidth={2.2} /></button></span></div>
      )}
      {(m.sensor || (m.contraTecnomagia && x.noObjeto)) && grade(m.protecao?.nome ?? (m.sensor ? "Sensor" : "Aparelho"), [false, true].map((p) => ({ nome: m.protecao?.opcoes[p ? 1 : 0] ?? (p ? "Protegido" : "Sem proteção"), on: x.protegido === p, escolher: () => onMudar({ ...x, protegido: p }) })))}
      {textos.length > 0 && <p className="ntc">{textos.join(" ")}</p>}
      <SurtosDaMagia m={m} x={x} ficha={ficha} livre={livre} onMudar={onMudar} />
    </>
  );
}
