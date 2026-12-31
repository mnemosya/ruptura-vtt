"use client";

/**
 * Trajetória Serpentina, depois de acertar: quem atacou clica no mapa para onde cada disparo
 * segue. Aqui moram a escolha, os arcos e a faixa; quem grava é `desviarAction`.
 */

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { FecharFaixa } from "./AbasDasFaixas";
import { reparteOsDesvios } from "./familias";
import { Espera, Rosto, Vao, corDe } from "./FaixaDaTroca";
import { type Arco, type Desvio, NUMERO, type Ponta, type Vaga, arcoLivre, juntarDesvios, vagasDoDesvio } from "./serpentina";
import type { Lutador, Troca } from "./troca";
import { type Livre, useLugarDaFaixa } from "./useLugarDaFaixa";

/** Onde os disparos estão indo. `ativo`: a vaga que o próximo clique preenche; `null` = nada a escolher. */
export interface Escolha { vagas: readonly Vaga[]; ativo: number | null; aberta: boolean; alcanca: readonly string[] }

/** Quem foi atingido e ainda não disse para onde o disparo segue. */
export const quemDesvia = (t: Troca | null) => (t?.fase === "regiao" ? t.alvos.filter((a) => a.desvia) : []);

/** `alcance`: quem cada criatura atingida tem ao alcance. */
export function useDesvio(troca: Troca | null, alcance: (de: string) => string[]) {
  const origens = quemDesvia(troca), slug = troca?.armaUsada?.slug, chave = origens.length ? `${troca!.grupoId}:${origens.map((a) => a.logId).join()}` : null;
  const [x, setX] = useState<{ chave: string | null; para: (string | null)[]; ativo: number | null }>({ chave: null, para: [], ativo: 0 });
  useEffect(() => setX({ chave, para: [], ativo: 0 }), [chave]);
  const meu = x.chave === chave ? x : { chave, para: [], ativo: 0 };
  const perto = new Map(origens.map((a) => [a.alvo.tokenId, alcance(a.alvo.tokenId)]));
  const vagas: Vaga[] = vagasDoDesvio(origens.map((a) => ({ tokenId: a.alvo.tokenId, disparos: a.disparos })), reparteOsDesvios(slug)).filter((v) => perto.get(v.de)!.length > 0)
    .map((v, i) => ({ ...v, para: meu.para[i] && perto.get(v.de)!.includes(meu.para[i]!) ? meu.para[i] : null }));
  const ativo = meu.ativo !== null && vagas[meu.ativo] ? meu.ativo : null, alcanca = ativo === null ? [] : perto.get(vagas[ativo].de)!;
  const livre = (para: readonly (string | null)[]) => { const i = para.findIndex((id) => !id); return i < 0 ? null : i; };
  const por = (para: (string | null)[], a: number | null) => setX({ chave, para, ativo: a });
  return {
    vagas, ativo, alcanca, aberta: vagas.length > 0,
    /** Serve para clicar agora: um destino ao alcance, ou, com tudo escolhido, um dos escolhidos. */
    pode: (id: string) => (ativo !== null ? alcanca.includes(id) : vagas.some((v) => v.para === id)),
    escolher: (id: string) => {
      const para = vagas.map((v) => v.para), i = ativo ?? para.lastIndexOf(id);
      if (i < 0 || (ativo !== null && !alcanca.includes(id))) return;
      const sai = para[i] === id;
      para[i] = sai ? null : id;
      por(para, sai ? i : livre(para));
    },
    ir: (i: number) => { const para = vagas.map((v) => v.para); por(para, ativo === i ? livre(para) : i); },
    /** Esc ou botão direito: volta o último destino. */
    voltar: () => { const para = vagas.map((v) => v.para), i = para.reduce((u, id, k) => (id ? k : u), -1); if (i >= 0) { para[i] = null; por(para, i); } },
    desvios: juntarDesvios(vagas.flatMap((v): Desvio[] => (v.para ? [{ de: v.de, para: v.para, disparos: v.disparos }] : []))),
    /** Todos os destinos possíveis, para a faixa sair de cima deles. */
    destinos: [...new Set([...perto.values()].flat())],
  };
}

type NoPalco = Ponta & { id: string };
const caixa = (q: NoPalco) => ({ left: q.x - q.raio, top: q.y - q.raio, width: q.raio * 2, height: q.raio * 2 });

/** No palco: o alcance de quem foi atingido, os destinos possíveis e um arco por disparo desviado. */
export function ArcosDoDesvio({ vagas, ativo = null, alcanca = [], apontado = null, longe = [], lugar, metros, circulo, nomeDe }: {
  vagas: readonly Vaga[]; ativo?: number | null; alcanca?: readonly string[]; apontado?: string | null; /** Fora do alcance do disparo que se escolhe agora. */ longe?: readonly string[];
  lugar: (id: string) => NoPalco | null; metros: (a: string, b: string) => number; /** Até onde vai, em pixels, a partir da criatura atingida. */ circulo?: number | null; nomeDe?: (id: string) => string;
}) {
  const naCena = [...new Set([...vagas.flatMap((v) => [v.de, v.para]), ...alcanca, ...longe])].flatMap((id) => (id && lugar(id)) || []);
  type Feito = Arco & { de: string; para: string; lado: 1 | -1 };
  const doPar = <T extends Feito>(l: readonly T[], de: string, para: string) => l.filter((q) => q.de === de && q.para === para);
  const arco = (de: string, para: string, ja: readonly Feito[]) => { const a = lugar(de), b = lugar(para), x = a && b && arcoLivre(a, b, metros(de, para), naCena.filter((q) => q.id !== de && q.id !== para), ja, doPar(ja, de, para)[0]?.lado); return x ? { ...x, de, para } : null; };
  // Um arco por lado: do terceiro disparo do mesmo par em diante, o número entra num que já existe.
  const feitos = vagas.reduce<(Feito & { nomes: string[] })[]>((l, v) => {
    if (!v.para) return l;
    const par = doPar(l, v.de, v.para);
    if (par.length > 1) { const menor = par[1].nomes.length < par[0].nomes.length ? par[1] : par[0]; return l.map((q) => (q === menor ? { ...q, nomes: [...q.nomes, v.nome] } : q)); }
    const d = arco(v.de, v.para, l);
    return d ? [...l, { ...d, nomes: [v.nome] }] : l;
  }, []);
  // Dois arcos podem sair do mesmo ponto: o segundo número anda no próprio arco.
  const numeros = feitos.reduce<{ x: number; y: number; nome: string }[]>((l, d) => { const cobre = l.some((q) => Math.hypot(q.x - d.inicio.x, q.y - d.inicio.y) < NUMERO * 0.75); return [...l, { ...(cobre ? d.adiante : d.inicio), nome: d.nomes.join(" e ") }]; }, []);
  const vaga = ativo === null ? null : vagas[ativo], centro = vaga && lugar(vaga.de);
  const previa = !vaga ? [] : alcanca.filter((id) => id !== vaga.para).flatMap((id) => { const d = doPar(feitos, vaga.de, id).length < 2 ? arco(vaga.de, id, feitos) : null; return d?.fio ? [{ ...d, id }] : []; });
  const sobre = apontado ? lugar(apontado) : null, escolhidos = new Set(vagas.map((v) => v.para)), ligada = !!apontado && (ativo !== null ? alcanca.includes(apontado) : escolhidos.has(apontado));
  return (
    <div className="cbt-sob" data-testid="desvio-no-mapa">
      {longe.map((id) => { const q = lugar(id); return q && <span key={id} className="cbt-alvo longe" style={caixa(q)} aria-hidden="true" />; })}
      <svg className="cbt-caminho cbt-desvio" aria-hidden="true">
        {centro && !!circulo && <circle className="alc" cx={centro.x} cy={centro.y} r={circulo} />}
        {previa.map((d) => <path key={d.id} className="prv" data-on={d.id === apontado || undefined} d={d.fio} pathLength={d.conta} />)}
        {feitos.map((d, i) => <path key={i} className="cur" d={d.cheio} data-testid="desvio-arco" />)}
      </svg>
      {alcanca.map((id) => { const q = lugar(id); return q && !escolhidos.has(id) && <span key={id} className="cbt-alvo pd" style={caixa(q)} aria-hidden="true" data-testid={`desvio-pode-${id}`} />; })}
      {vagas.map((v, i) => { const q = v.para ? lugar(v.para) : null; return q && v.para !== vaga?.de && vagas.findIndex((y) => y.para === v.para) === i && <span key={i} className="cbt-alvo al" style={caixa(q)} aria-hidden="true" />; })}
      {/* Por último: quem desvia agora pode também ter recebido um disparo. */}
      {centro && <span className="cbt-alvo sai" style={caixa(centro)} aria-hidden="true" data-testid="desvio-sai" />}
      {sobre && ligada && <><span className="cbt-alvo sb" style={caixa(sobre)} aria-hidden="true" />{nomeDe && <span className="cbt-nom" style={{ left: sobre.x, top: sobre.y + sobre.raio + 5 }}>{nomeDe(sobre.id)}</span>}</>}
      {numeros.map((d, i) => <span key={i} className={d.nome.length > 1 ? "cbt-ndp cpr" : "cbt-ndp"} style={{ left: d.x, top: d.y }}>{d.nome}</span>)}
    </div>
  );
}

/** A faixa enquanto se escolhe: um botão por disparo e, no fim, sempre no mesmo lugar, o que confirma. */
export function FaixaDoDesvio({ arma, d, quem, tokens, ocupada, livre, onDesviar, onFechar }: {
  arma: string; d: ReturnType<typeof useDesvio>; quem: (id: string) => Lutador | null; tokens: ReadonlyMap<string, TokenApresentacao>; ocupada: boolean; livre: Livre | null;
  onDesviar: (l: Desvio[]) => void; onFechar?: () => void;
}) {
  const lugar = useLugarDaFaixa(livre), dividida = new Set(d.vagas.map((v) => v.de)).size > 1, vai = d.desvios.length > 0;
  const rosto = (id: string) => { const l = quem(id); return l && <span className="ps" style={corDe(l)}><Rosto l={l} tokens={tokens} /></span>; };
  return (
    <div {...lugar} className={onFechar ? "fa mi dsv cx" : "fa mi dsv"} role="dialog" aria-label={`${arma}: desviar os disparos`} data-testid="combate-desvio">
      {onFechar && <FecharFaixa onFechar={onFechar} />}
      <div className="jb"><div className="ji"><div className="inf">
        {d.ativo !== null ? <Espera>{arma}: escolha para onde desvia</Espera> : <span className="ttl">{arma}</span>}<Vao />
        <span className="rot2">Disparo</span>
        <div className="seg dsp" role="group" aria-label="Disparo">
          {d.vagas.map((v, i) => (
            <button key={i} type="button" className="u" aria-pressed={i === d.ativo} aria-label={`Disparo ${v.nome}${v.para ? `: desvia para ${quem(v.para)?.nome ?? ""}` : ""}`} onClick={() => d.ir(i)} data-testid={`desvio-vaga-${i}`}>
              {v.nome}{dividida && <>{rosto(v.de)}<ChevronRight size={12} strokeWidth={2.4} aria-hidden="true" /></>}{v.para ? rosto(v.para) : <span className="vz" />}
            </button>
          ))}
        </div>
        <button type="button" className={vai ? "botao botao--solid sai" : "botao botao--neutro sai"} disabled={ocupada} onClick={() => onDesviar(d.desvios)} data-testid="desvio-confirmar">{vai ? "Desviar" : "Não desviar"}</button>
      </div></div></div>
    </div>
  );
}
