"use client";

/** A troca de ataque e defesa, igual para a mesa toda; os botões só aparecem para quem decide. */

import { FecharFaixa } from "./AbasDasFaixas";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Minus, Plus, Shield, SlidersHorizontal, Swords, Undo2, Wind, type LucideIcon } from "lucide-react";
import { BODY_REGIONS, type BodyRegion, damageDice, resolveMarginBand } from "@/lib/character/attack";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { PrecoDaSobrecarga } from "./BotaoDeSurto";
import { useRecursosDoToken } from "./CartaoDeRecursos";
import { BotaoDeRolar } from "./mao";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { Retrato, corDoLado, estiloVar } from "./pecas";
import {
  type AlvoDaTroca, type DefesaFeita, type Lutador, type OpcaoDeDefesa, type Parcela, type TipoDeDefesa, type Troca,
  COBERTURA_TOTAL, NOME_DA_DEFESA, ajustesDaDefesa, dadosDosExtras, desfecho, extrasDosGolpes, maisNoDano, minimoNoDado, nomeDaMargem, podeTrocarODado, somar,
} from "./troca";
import { type Grau, NOMES_DA_COBERTURA } from "./cobertura";
import { type LadoDoCorpo, ROTULO_DO_FERIMENTO, nomeDoFerimento } from "./estado";
import { type Livre, useLugarDaFaixa } from "./useLugarDaFaixa";
import type { Correcao, Resposta, TrocaNaTela } from "./useTroca";

const ICONE: Record<TipoDeDefesa, LucideIcon> = { esquivar: Wind, bloquear: Shield, aparar: Swords };
const REGIAO: Record<BodyRegion, [string, string]> = { cabeca: ["Cabeça", "na Cabeça"], tronco: ["Tronco", "no Tronco"], bracos: ["Braços", "nos Braços"], pernas: ["Pernas", "nas Pernas"] };
const COR_DO_DADO = { defesa: "#9fb4c7", dano: "#ff5f74" };
export const sinal = (n: number) => (n < 0 ? `–${-n}` : `+${n}`);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const lista = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** Um token pode ter saído do mapa: a sigla sai do nome gravado no ataque. */
export function Rosto({ l, tokens }: { l: Lutador; tokens: ReadonlyMap<string, TokenApresentacao> }) {
  const token = tokens.get(l.tokenId) ?? { sigla: l.nome.slice(0, 2).toUpperCase() } as TokenApresentacao;
  return <span className="av"><Retrato token={token} lado={l.pn ? "pn" : "pj"} /></span>;
}
export const corDe = (l: Lutador) => estiloVar({ "--k": corDoLado(l.pn ? "pn" : "pj") });

export function Lado({ l, sub, resto, dado, sobrecarga, parcelas, total, forte, direita, nota, tokens }: {
  l: Lutador; sub: string; /** O fim do subtítulo, que nunca é cortado. */ resto?: string; /** No lugar da conta, quando não há dado. */ nota?: ReactNode; dado: number | null; sobrecarga?: boolean; parcelas: Parcela[]; total: string; forte: boolean; direita?: boolean; tokens: ReadonlyMap<string, TokenApresentacao>;
}) {
  const numero = <span className={forte ? "tt v" : "tt"}>{total}</span>, rosto = <Rosto l={l} tokens={tokens} />;
  return (
    <div className={direita ? "fl d" : "fl"} style={corDe(l)}>
      {direita ? numero : rosto}
      <span>
        <b>{l.nome}</b>{resto ? <small className="armx"><i>{sub}</i><span>{resto}</span></small> : <small>{sub}</small>}
        {dado !== null && (
          <span className="co">
            <span className={sobrecarga ? "sb" : ""}>d10 <b>{dado}</b></span>
            {parcelas.map((p, i) => <span key={i}>{p.valor < 0 ? "" : "+ "}{p.nome} <b>{p.valor < 0 ? `–${-p.valor}` : p.valor}</b></span>)}
          </span>
        )}
        {dado === null && nota && <span className="co">{nota}</span>}
      </span>
      {direita ? rosto : numero}
    </div>
  );
}

function Passo({ valor, rotulo, tam = 13, onMudar }: { valor: string | number; rotulo: string; tam?: number; onMudar: (d: 1 | -1) => void }) {
  return (
    <span className="stp">
      <button type="button" className="u" aria-label={`Diminuir ${rotulo}`} onClick={() => onMudar(-1)}><Minus size={tam} strokeWidth={2.2} /></button>
      <b>{valor}</b>
      <button type="button" className="u" aria-label={`Aumentar ${rotulo}`} onClick={() => onMudar(1)}><Plus size={tam} strokeWidth={2.2} /></button>
    </span>
  );
}
export { Passo };

export const Espera = ({ children }: { children: ReactNode }) => <span className="agu2"><i />{children}</span>;
export const Vao = () => <span className="vao" />;
export const BAIXO = { height: 34 };

/** O que a defesa daria com estas escolhas: é o que o narrador vê antes de liberar. */
interface Leitura { defesa: DefesaFeita | null; margem: number | null; acertou: boolean; bloqueou: boolean; regioes: BodyRegion[] }

export function FaixaDaTroca({ tela, troca: t, trilha, narrador, tokens, campaignId, recolhida, magicas, livre, onRecolher, onFechar, onErro }: {
  tela: TrocaNaTela; troca: Troca; trilha: EstadoTrilha; narrador: boolean; tokens: ReadonlyMap<string, TokenApresentacao>; campaignId: string;
  recolhida: boolean; /** Prumo e Sobressalto de quem olha. */ magicas?: ReactNode; livre: Livre | null; onRecolher: () => void; /** O X: tira da frente, sem decidir nada. */ onFechar?: () => void; onErro: (e: string) => void;
}) {
  const [respondendo, setRespondendo] = useState(false);
  const [reacao, setReacao] = useState(true);
  const [ajuste, setAjuste] = useState(0);
  const [ajustando, setAjustando] = useState(false);
  /** `null` = a que o mapa mostra. */
  const [cobertura, setCobertura] = useState<Grau | null>(null);
  const [membro, setMembro] = useState<LadoDoCorpo>("direito");
  const [trocadas, setTrocadas] = useState<Record<string, { defesa?: TipoDeDefesa; reacao?: boolean }>>({});
  const [regioes, setRegioes] = useState<Record<string, BodyRegion>>({});
  /** Narrador: trocando a defesa que o PN já fez. */
  const [corrigindo, setCorrigindo] = useState(false), corrigindoRef = useRef(false);
  corrigindoRef.current = corrigindo;
  const lugar = useLugarDaFaixa(livre);
  const { fase } = t, varios = t.alvos.length > 1, a = t.alvos[0], minhaVez = tela.meu(t.atacante), decide = minhaVez || (narrador && respondendo);
  useEffect(() => { setRespondendo(false); setReacao(true); setAjuste(0); if (!corrigindoRef.current) setAjustando(false); setCobertura(null); }, [t.grupoId, fase]);
  useEffect(() => { setCorrigindo(false); setAjustando(false); }, [t.grupoId]);
  const trocaODado = podeTrocarODado(t) && decide;
  const fichaDe = trocaODado ? t.atacante.tokenId : null;
  const ficha = useRecursosDoToken(campaignId, fichaDe, 0, onErro).dados?.character;

  // ── Leitura ───────────────────────────────────────────────────────
  const conta = (l: Lutador) => { const p = trilha.participantes.find((x) => x.id === l.tokenId); return p ? { total: p.reacoesTotal, livres: reacoesRestantes(p) } : { total: 1, livres: 1 }; };
  const opcoesDe = (x: AlvoDaTroca): OpcaoDeDefesa[] => tela.opcoes(x)?.alvo?.opcoes ?? [];
  /** Com a Liberação automática, a defesa sai da tela de quem atacou: ninguém escolhe nada. */
  const pelaMesa = (x: AlvoDaTroca) => x.fase === "defesa" && !!x.sozinha && !x.proposta && !tela.desistiu(x);
  /** Narrador: a defesa automática espera ser liberada. */
  const automatica = (x: AlvoDaTroca) => narrador && !pelaMesa(x) && x.fase === "defesa" && x.alvo.pn && !!tela.opcoes(x)?.alvo && (!!x.proposta || (trilha.defesaAutomatica && opcoesDe(x).length === 0));
  /** O PN rola a própria defesa: enquanto os dados não param, ninguém escolhe por ele. */
  const sozinho = (x: AlvoDaTroca) => pelaMesa(x) || (narrador && x.alvo.pn && x.fase === "defesa" && trilha.defesaAutomatica && !tela.desistiu(x) && trilha.participantes.find((q) => q.id === x.alvo.tokenId)?.defesaPreferida !== "escolho");
  const corrigivel = (x: AlvoDaTroca) => narrador && !!x.correcao && x.dano === null && !x.aplicado, daParaCorrigir = t.alvos.some(corrigivel), corrige = corrigindo && daParaCorrigir, { segurar } = tela;
  // Corrigindo, o resultado não some sozinho.
  useEffect(() => { if (!corrige) return; segurar(true); return () => segurar(false); }, [corrige, segurar]);
  const grauDe = (x: AlvoDaTroca): Grau => (varios ? null : cobertura) ?? tela.noMeio(t, x).grau;
  const daCobertura = (x: AlvoDaTroca) => ({ cobertura: grauDe(x), escudo: tela.opcoes(x)?.alvo?.escudo ?? 0 as const, ignoraParcial: t.parcelas.some((q) => q.nome === "Prumo") });
  const somaDaCobertura = (x: AlvoDaTroca) => somar(ajustesDaDefesa({ reacao: true, ajuste: 0, ...daCobertura(x) }));
  const temReacao = (x: AlvoDaTroca) => conta(x.alvo).livres >= (x.duas ? 2 : 1);
  const respostaDe = (x: AlvoDaTroca): Resposta => {
    const e = trocadas[x.workflowId] ?? {};
    return { defesa: x.proposta ? e.defesa ?? x.proposta.tipo : null, reacao: !!x.proposta && (e.reacao ?? x.proposta.reacao) && temReacao(x), ajuste: varios ? 0 : ajuste, cobertura: grauDe(x) };
  };
  const ler = (x: AlvoDaTroca): Leitura => {
    if (!automatica(x)) return { defesa: x.defesa, margem: x.margem, acertou: x.acertou, bloqueou: x.bloqueou, regioes: x.regioes };
    const r = respostaDe(x), op = opcoesDe(x).find((o) => o.tipo === r.defesa);
    if (r.cobertura === 3) return { margem: null, acertou: false, bloqueou: false, regioes: [], defesa: { tipo: null, nome: COBERTURA_TOTAL, dado: null, parcelas: [], total: null, reacao: false, por: null } };
    if (!x.proposta || !op) { const d = desfecho(t.total, null); return { ...d, defesa: { tipo: null, nome: "Sem defesa", dado: null, parcelas: [], total: null, reacao: false, por: null } }; }
    const parcelas = [...op.parcelas, ...ajustesDaDefesa({ ...r, ...daCobertura(x) })], total = x.proposta.dado + somar(parcelas);
    return { ...desfecho(t.total, { tipo: op.tipo, total }), defesa: { tipo: op.tipo, nome: NOME_DA_DEFESA[op.tipo], dado: x.proposta.dado, parcelas, total, reacao: r.reacao, por: null } };
  };
  const lida = ler(a), l: Leitura = lida.defesa?.nome === COBERTURA_TOTAL ? { ...lida, margem: null } : lida, vence = l.margem === null ? null : !l.bloqueou && l.margem >= 0;
  const inconsciente = (x: Lutador) => !!tokens.get(x.tokenId)?.condicoes?.includes("inconsciente");
  const disparos = t.alvos.reduce((s, x) => s + x.disparos, 0);
  const ver = (x: Lutador) => narrador || !x.pn;

  // ── Peças da linha de baixo ───────────────────────────────────────
  const botaoRecusar = (baixo?: boolean) => <button type="button" className="u bt" style={baixo ? BAIXO : undefined} disabled={tela.ocupada} onClick={() => void tela.cancelar(t)}>Recusar</button>;
  /** `gastou`: o que esta defesa já levou, e volta se a chave desligar. */
  const chaveDaReacao = (quem: Lutador, usa: boolean, onTrocar: () => void, preco: number, gastou = 0) => {
    const { total, livres: sobram } = conta(quem), livres = sobram + gastou;
    return (
      <button type="button" className="u sw2" aria-pressed={usa} disabled={livres < preco} onClick={onTrocar} data-testid="troca-reacao">
        <i /><span className="x">Reação<span className="rq">{Array.from({ length: total }, (_, i) => <i key={i} className={i < livres - (usa ? preco : 0) ? "c" : i < livres ? "p" : ""} />)}</span></span>
      </button>
    );
  };
  const botaoAjuste = <button type="button" className="u ajb" aria-label="Ajustar rolagem" aria-expanded={ajustando} onClick={() => setAjustando((v) => !v)}><SlidersHorizontal size={20} strokeWidth={1.8} /></button>;
  const graus: Grau[] = narrador ? [0, 1, 2, 3] : [0, 1, 2];
  const linhaDeAjuste = (qual: Grau, mod: number, onGrau: (g: Grau) => void, onMod: (n: number) => void) => ajustando && (
    <div className="inf p" style={{ justifyContent: "flex-end", paddingRight: 14 }}>
      {!t.corpoACorpo && <><span className="rot2" style={{ marginLeft: 10 }}>Cobertura</span>
        <div className="seg cbs" role="group" aria-label="Cobertura">{graus.map((g) => <button key={g} type="button" className="u" aria-pressed={qual === g} onClick={() => onGrau(g)} data-testid={`troca-cobertura-${g}`}>{NOMES_DA_COBERTURA[g]}</button>)}</div><Vao /></>}
      <span className="rot2">Modificador</span><Passo valor={mod ? sinal(mod) : "0"} rotulo="modificador" onMudar={(d) => onMod(Math.max(-20, Math.min(20, mod + d)))} />
    </div>
  );
  const linhaDoAjuste = linhaDeAjuste(grauDe(a), ajuste, setCobertura, setAjuste);
  const minimo = (o: OpcaoDeDefesa, usa: boolean, mais = 0) => {
    const n = minimoNoDado(t.total, o.tipo, o.bonus + mais, usa);
    return n === null ? "" : n >= 10 ? "10" : `${n}+`;
  };
  const maoDaDefesa = (tokenId: string) => ({ tokenId, dados: [{ lados: 10, cor: COR_DO_DADO.defesa }] });
  const doAliado = (x: AlvoDaTroca) => tela.opcoes(x)?.aliados.map((q) => {
    const min = minimo(q.opcoes[0], true);
    return (
      <BotaoDeRolar key={q.tokenId} className="u opc t pj" disabled={tela.ocupada} mao={maoDaDefesa(q.tokenId)} data-testid="troca-proteger"
        onRolar={(f) => void tela.defender(t, [{ alvo: x, resposta: { defesa: "bloquear", reacao: true, ajuste: 0, porTokenId: q.tokenId } }], f)}>
        <Shield size={19} strokeWidth={1.7} />Bloquear por {x.alvo.nome}<em>{min}</em><small>{min ? "no dado" : "Não alcança"}</small>
      </BotaoDeRolar>
    );
  }) ?? [];

  const escolherDefesa = (x: AlvoDaTroca) => {
    const usa = reacao && temReacao(x), total = grauDe(x) === 3, aliados = narrador ? [] : doAliado(x);
    const responder = (defesa: TipoDeDefesa | null, f: number) => void tela.defender(t, [{ alvo: x, resposta: { defesa, reacao: defesa !== null && usa, ajuste, cobertura: grauDe(x) } }], f);
    return (
      <>
        {aliados.length > 0 && <div className="inf"><Vao />{aliados}</div>}
        <div className="inf">
          {!total && chaveDaReacao(x.alvo, usa, () => setReacao((v) => !v), x.duas ? 2 : 1)}
          {total && <Vao />}
          {!total && opcoesDe(x).map((o) => {
            const Icone = ICONE[o.tipo], min = minimo(o, usa, ajuste + somaDaCobertura(x));
            return (
              <BotaoDeRolar key={o.tipo} className="u opc t" disabled={tela.ocupada} mao={maoDaDefesa(x.alvo.tokenId)} onRolar={(f) => responder(o.tipo, f)} data-testid={`troca-${o.tipo}`}>
                <Icone size={19} strokeWidth={1.7} />{NOME_DA_DEFESA[o.tipo]}<em>{min}</em><small>{min ? "no dado" : "Não alcança"}</small>
              </BotaoDeRolar>
            );
          })}
          {total ? <button type="button" className="u prim" disabled={tela.ocupada} onClick={() => responder(null, 0)} data-testid="troca-liberar">Liberar</button>
            : <button type="button" className="u opc n" disabled={tela.ocupada} onClick={() => responder(null, 0)} data-testid="troca-nao-defender">Não defender</button>}
          {botaoAjuste}
        </div>
        {linhaDoAjuste}
      </>
    );
  };

  const conferir = (x: AlvoDaTroca) => {
    const r = respostaDe(x), escolhe = !!x.proposta && r.cobertura !== 3, mudar = (m: { defesa?: TipoDeDefesa; reacao?: boolean }) => setTrocadas((e) => ({ ...e, [x.workflowId]: { ...e[x.workflowId], ...m } }));
    return (
      <>
        <div className="inf">
          {escolhe && chaveDaReacao(x.alvo, r.reacao, () => mudar({ reacao: !r.reacao }), x.duas ? 2 : 1)}
          {escolhe && opcoesDe(x).map((o) => {
            const Icone = ICONE[o.tipo];
            return (
              <button key={o.tipo} type="button" className="u opc t t2o" aria-pressed={o.tipo === r.defesa} onClick={() => mudar({ defesa: o.tipo })} data-testid={`troca-conferir-${o.tipo}`}>
                <Icone size={19} strokeWidth={1.7} />{NOME_DA_DEFESA[o.tipo]}<em>{x.proposta!.dado + o.bonus + somar(ajustesDaDefesa({ ...r, ...daCobertura(x) }))}</em>
              </button>
            );
          })}
          {x.proposta && botaoAjuste}
          <Vao />
          {botaoRecusar()}
          <button type="button" className="u prim" disabled={tela.ocupada} onClick={() => void tela.liberar(t, [{ alvo: x, resposta: r }])} data-testid="troca-liberar">Liberar</button>
        </div>
        {x.proposta && linhaDoAjuste}
      </>
    );
  };

  // Depois da defesa: cada clique já vale, com o mesmo dado, até o dano sair.
  const comoFicou = (x: AlvoDaTroca): Correcao => { const c = x.correcao!; return { defesa: c.tipo ?? c.era.tipo ?? c.opcoes[0].tipo, reacao: c.grau === 3 ? c.era.reacao : !!x.defesa?.reacao, ajuste: c.ajuste, cobertura: c.grau }; };
  const mudarDefesa = (x: AlvoDaTroca, m: Partial<Correcao>) => void tela.corrigir(t, x, { ...comoFicou(x), ...m });
  const botaoCorrigir = daParaCorrigir && !corrige && <button type="button" className="u bt" style={BAIXO} onClick={() => setCorrigindo(true)} data-testid="troca-corrigir">Corrigir defesa</button>;
  const fecharCorrecao = <>{t.alvos.every((x) => x.dano === null) && botaoRecusar()}<button type="button" className="u prim" onClick={() => { setCorrigindo(false); setAjustando(false); }} data-testid="troca-corrigida">Pronto</button></>;
  const corrigir = (x: AlvoDaTroca) => {
    const c = x.correcao!, agora = comoFicou(x), preco = x.duas ? 2 : 1, total = c.grau === 3;
    const resultadoCom = (o: OpcaoDeDefesa) => c.dado + o.bonus + somar(ajustesDaDefesa({ ...agora, escudo: c.escudo, ignoraParcial: t.parcelas.some((q) => q.nome === "Prumo") }));
    return (
      <>
        <div className="inf">
          {!total && chaveDaReacao(x.alvo, agora.reacao, () => mudarDefesa(x, { reacao: !agora.reacao }), preco, agora.reacao ? preco : 0)}
          {!total && c.opcoes.map((o) => {
            const Icone = ICONE[o.tipo];
            return (
              <button key={o.tipo} type="button" className="u opc t t2o" aria-pressed={o.tipo === c.tipo} disabled={tela.ocupada} onClick={() => mudarDefesa(x, { defesa: o.tipo })} data-testid={`troca-corrigir-${o.tipo}`}>
                <Icone size={19} strokeWidth={1.7} />{NOME_DA_DEFESA[o.tipo]}<em>{resultadoCom(o)}</em>
              </button>
            );
          })}
          {botaoAjuste}
          <Vao />
          {fecharCorrecao}
        </div>
        {linhaDeAjuste(c.grau, c.ajuste, (cobertura) => mudarDefesa(x, { cobertura }), (n) => mudarDefesa(x, { ajuste: n }))}
      </>
    );
  };

  const golpear = (golpes: { alvo: AlvoDaTroca; regiao: BodyRegion | null }[], conteudo: ReactNode, id: string) => {
    const somam = extrasDosGolpes(t.alvos, golpes.map((g) => g.alvo)), dados = golpes.flatMap((g, k) => { const d = damageDice(g.alvo.danoFormula, g.regiao !== null && (g.alvo.margem ?? 0) >= 7); return [...(d ? Array.from({ length: d.quantidade }, () => d.lados) : []), ...dadosDosExtras(somam[k])].map((lados) => ({ lados, cor: COR_DO_DADO.dano })); });
    return (
      <BotaoDeRolar key={id} className="u prim" disabled={tela.ocupada} mao={dados.length ? { tokenId: t.atacante.tokenId, dados } : undefined}
        onRolar={(f) => void tela.dano(t, golpes, f)} data-testid={`troca-${id}`}>{conteudo}</BotaoDeRolar>
    );
  };
  const dadoDoCritico = (x: AlvoDaTroca) => { const d = (x.margem ?? 0) >= 7 ? damageDice(x.danoFormula, true) : null; return d ? ` + 1d${d.lados}` : ""; };
  const regiaoDe = (x: AlvoDaTroca) => (x.bloqueou || x.naCobertura ? null : x.regioes.find((r) => r === regioes[x.workflowId]) ?? (x.regioes.includes("tronco") ? "tronco" : x.regioes[0]));
  const seletorDeRegiao = (x: AlvoDaTroca, rotulo: string) => (
    <div className="seg sgr" role="group" aria-label={rotulo}>{BODY_REGIONS.map((r) => (
      <button key={r} type="button" className="u" aria-pressed={r === regiaoDe(x)} disabled={!x.regioes.includes(r)} onClick={() => setRegioes((e) => ({ ...e, [x.workflowId]: r }))} data-testid={varios ? undefined : `troca-regiao-${r}`}>{REGIAO[r][0]}</button>
    ))}</div>
  );
  /** A conta do dano já com a margem: "1d6 + 2". */
  const formulaDe = (x: AlvoDaTroca) => x.danoFormula && (maisNoDano(x.danoFormula, resolveMarginBand(x.margem ?? 0).flatModifier) + dadoDoCritico(x)).replace(/\s*([+-])\s*/g, (_, s: string) => (s === "-" ? " – " : " + "));

  const gasto = <><span>Gasta <em>{t.pa} PA</em></span>{t.municao > 0 && <span>e <em>{plural(t.municao, "munição", "munições")}</em></span>}</>;
  // "de dano cortante e ígneo"; com mais de um tipo, quanto veio de cada.
  const deDano = (x: AlvoDaTroca) => `de dano${x.partes.length ? ` ${lista(x.partes.map((p) => p.tipo))}` : ""}`;
  const porTipo = (x: AlvoDaTroca) => (x.partes.length > 1 ? x.partes.map((p, i) => <span key={p.tipo}>{i ? "+ " : ""}<em>{p.valor}</em> {p.tipo}</span>) : null);
  const resultado = () => {
    if (varios) {
      const nomes = t.alvos.filter((x) => { const y = ler(x); return y.acertou || y.bloqueou; }).map((x) => (ler(x).defesa?.por ?? x.alvo).nome);
      return <span className="dnn"><span><b>{nomes.length ? `${lista(nomes)} ${nomes.length > 1 ? "atingidos" : "atingido"}` : "Ninguém foi atingido"}</b><small>{gasto}</small></span></span>;
    }
    const quem = l.defesa?.por ?? a.alvo;
    if (a.naCobertura && a.dano !== null) {
      const q = a.aplicado?.protecao;
      return <span className="dnn"><b style={{ color: "#9fb4c7" }}>{a.dano}</b><span><b>{deDano(a)} {a.naCobertura.id ? `em ${a.naCobertura.nome}` : "no escudo"}</b><small>{q && (a.naCobertura.id || ver(quem)) ? <span>Durabilidade <em>{q.antes} → {q.depois}</em></span> : gasto}</small></span></span>;
    }
    if (l.defesa?.nome === COBERTURA_TOTAL) return <span className="dnn"><b className="z">0</b><span><b>A cobertura segurou</b><small>{gasto}</small></span></span>;
    if (!l.acertou && !l.bloqueou) {
      const fez = l.defesa?.tipo === "aparar" ? "aparou" : l.defesa?.tipo === "bloquear" ? "bloqueou" : "esquivou";
      return <span className="dnn"><b className="z">0</b><span><b>{quem.nome} {fez}</b><small>{gasto}</small></span></span>;
    }
    const ap = a.aplicado, prot = ap?.protecao;
    if (ap?.desfeito) return <span className="dnn"><b className="z">0</b><span><b>Dano desfeito</b><small><span>{quem.nome}</span></small></span></span>;
    if (a.bloqueou) {
      return (
        <span className="dnn"><b>{a.dano}</b><span><b>{deDano(a)} no escudo{l.defesa?.por ? ` de ${quem.nome}` : ""}</b><small>
          {ver(quem) && prot?.tipo === "pd" ? <><span>Durabilidade <em>{prot.antes} → {prot.depois}</em></span>{ap!.final > 0 && <span>· Atravessa <em>{ap!.final}</em></span>}</> : <span>{quem.nome}</span>}
        </small></span></span>
      );
    }
    const caiu = ap?.caiu || (ap && (ap.pvDepois !== null ? ap.pvDepois < 1 : inconsciente(quem)));
    return (
      <span className="dnn"><b>{ap && ver(quem) ? ap.final : a.dano}</b><span><b>{deDano(a)} {a.regiao ? REGIAO[a.regiao][1] : ""}</b><small>
        {ver(quem) ? <>
          {porTipo(a) ?? <span>Rolagem <em>{a.dano}</em></span>}
          {!!ap?.mitigado && <span>· MIT <em>–{ap.mitigado}</em></span>}
          {ap?.pvAntes != null && ap.pvDepois !== null && <span>· PV <em>{ap.pvAntes} → {ap.pvDepois}</em></span>}
        </> : <>{porTipo(a)}<span>{a.partes.length > 1 && "· "}{quem.nome}</span></>}
        {caiu && <span>· {quem.pn ? "Fica Inconsciente" : "Entra em Colapso"}</span>}
        {a.ferimento && <span>· {nomeDoFerimento(a.ferimento)}</span>}
      </small></span></span>
    );
  };

  // ── Linha de baixo, conforme a fase e quem olha ───────────────────
  const soEspera = (texto: string): ReactNode => (minhaVez && fase === "defesa" && t.alvos.every((x) => x.fase === "defesa")
    ? <div className="inf p" style={{ justifyContent: "space-between", paddingLeft: 24 }}><Espera>{texto}</Espera><button type="button" className="u bt" style={BAIXO} disabled={tela.ocupada} onClick={() => void tela.cancelar(t)} data-testid="troca-cancelar">Cancelar</button></div>
    : <div className="inf p"><Espera>{texto}</Espera></div>);
  const responderPor = (texto: string, quem: string, recusa: boolean) => (
    <div className="inf p" style={{ justifyContent: "flex-start", paddingLeft: 24 }}><Espera>{texto}</Espera><Vao />{botaoCorrigir}
      <button type="button" className="u bt" style={BAIXO} onClick={() => setRespondendo(true)} data-testid="troca-responder">Responder por {quem}</button>{recusa && botaoRecusar(true)}</div>
  );
  // Lado a lado, o preço é o mesmo: aparece uma vez, no último.
  const comSobrecarga = <>
    {trocaODado && <button type="button" className="u opc so sbl" disabled={tela.ocupada} onClick={() => void tela.sobrecarga(t, true, 0)} data-testid="troca-sobrecarga">
      <i className="lo1" />Usar o Dado de Sobrecarga<b className="pas">{t.total}<ArrowRight size={11} strokeWidth={3} aria-hidden="true" />{t.total - t.dado + t.sobrecarga!.dado}</b><PrecoDaSobrecarga ficha={ficha} />
    </button>}
  </>;
  let baixo: ReactNode = null, espera = false;
  const esperar = (texto: string) => { espera = !minhaVez; return soEspera(texto); };

  if (corrige) baixo = varios ? <div className="inf"><Vao />{fecharCorrecao}</div> : corrigir(a);
  else if (fase === "fim" || fase === "dano") {
    const desfaz = narrador ? t.alvos.filter((x) => x.aplicado?.podeDesfazer) : [], desfeito = desfaz.length > 0 && desfaz.every((x) => x.aplicado!.desfeito);
    baixo = (
      <div className="inf">{resultado()}<Vao />{botaoCorrigir}
        {desfaz.length > 0 && <button type="button" className="u bt" disabled={tela.ocupada} data-testid="troca-desfazer"
          onClick={() => void (async () => { for (const x of desfaz) await tela.desfazer(x, desfeito ? "refazer" : "desfazer"); })()}><Undo2 size={15} strokeWidth={2} />{desfeito ? "Refazer" : "Desfazer"}</button>}
      </div>
    );
  } else if (fase === "ferimento") {
    const x = t.alvos.find((q) => q.fase === "ferimento")!, m = x.massivo!, membros = m.parte !== "cabeca";
    if (!minhaVez && !narrador) baixo = esperar(`${t.atacante.nome} escolhe o Ferimento`);
    else baixo = (
      <div className="inf ms" data-testid="troca-massivo">
        <span className="dnn"><b>{x.aplicado!.final}</b><span><b>{deDano(x)}{varios ? ` em ${x.alvo.nome}` : ""}</b><small><span>Dano Massivo</span></small></span></span><Vao />
        {membros && <><span className="rot2" style={{ margin: 0 }}>{m.parte === "braco" ? "Braço" : "Perna"}</span>
          <div className="seg" role="group" aria-label="Lado">{(["esquerdo", "direito"] as const).map((q) => <button key={q} type="button" className="u" aria-pressed={membro === q} onClick={() => setMembro(q)}>{m.parte === "perna" ? (q === "direito" ? "Direita" : "Esquerda") : q === "direito" ? "Direito" : "Esquerdo"}</button>)}</div></>}
        {m.tipos.map((tipo) => <button key={tipo} type="button" className="u opc fr0" disabled={tela.ocupada} onClick={() => void tela.ferir(x, { tipo, lado: membros ? membro : null })} data-testid={`troca-ferimento-${tipo}`}>{ROTULO_DO_FERIMENTO[tipo]}</button>)}
        <button type="button" className="u opc n" disabled={tela.ocupada} onClick={() => void tela.ferir(x, null)} data-testid="troca-sem-ferimento">Sem Ferimento</button>
      </div>
    );
  } else if (fase === "sobrecarga") {
    baixo = (
      <div className="inf">
        <button type="button" className="u opc" disabled={tela.ocupada} onClick={() => void tela.sobrecarga(t, false, 0)} data-testid="troca-ficar">Ficar com {t.total}</button>
        {comSobrecarga}
      </div>
    );
  } else if (fase === "defesa" && !varios) {
    const { alvo } = a, texto = alvo.pn && !narrador && !pelaMesa(a) ? "Aguardando o narrador" : `${alvo.nome} escolhe a defesa`;
    const aliados = narrador ? [] : doAliado(a);
    if (automatica(a)) baixo = conferir(a);
    else if (sozinho(a)) baixo = esperar(`${alvo.nome} rola a defesa`);
    else if (tela.meu(alvo) || (narrador && respondendo)) baixo = escolherDefesa(a);
    else if (narrador) baixo = responderPor(texto, alvo.nome, true);
    else if (aliados.length) baixo = <div className="inf"><Espera>{texto}</Espera><Vao />{aliados}</div>;
    else baixo = esperar(texto);
  } else if (fase === "defesa") {
    const conferidos = t.alvos.filter(automatica), intocado = t.alvos.every((x) => x.fase === "defesa");
    const faltam = t.alvos.filter((x) => x.fase === "defesa" && !automatica(x)), meus = faltam.filter((x) => !sozinho(x) && (tela.meu(x.alvo) || (narrador && respondendo)));
    const pj = faltam.find((x) => !x.alvo.pn), pns = meus.filter((x) => x.alvo.pn && opcoesDe(x).some((o) => o.tipo === "esquivar"));
    if (conferidos.length) {
      baixo = <div className="inf">{resultado()}<Vao />{intocado && botaoRecusar()}
        <button type="button" className="u prim" disabled={tela.ocupada} onClick={() => void tela.liberar(t, conferidos.map((x) => ({ alvo: x, resposta: respostaDe(x) })))} data-testid="troca-liberar">Liberar</button></div>;
    } else if (narrador && pns.length > 1) {
      baixo = <div className="inf p" style={{ justifyContent: "flex-end" }}>
        <BotaoDeRolar className="u bt" style={BAIXO} disabled={tela.ocupada} onRolar={(f) => void tela.defender(t, pns.map((x) => ({ alvo: x, resposta: { defesa: "esquivar", reacao: conta(x.alvo).livres > 0, ajuste: 0 } })), f)}>Todos esquivam</BotaoDeRolar></div>;
    } else if (!meus.length) {
      const texto = pj ? `${pj.alvo.nome} escolhe a defesa` : narrador || faltam.every(pelaMesa) ? "Os PN rolam a defesa" : "Aguardando o narrador";
      baixo = narrador && pj ? responderPor(texto, pj.alvo.nome, intocado) : esperar(texto);
    }
  } else if (fase === "regiao") {
    const texto = a.naCobertura && !varios ? `${t.atacante.nome} rola o dano` : `${t.atacante.nome} escolhe a Região`, abertos = t.alvos.filter((x) => x.fase === "regiao");
    if (!decide) baixo = narrador ? responderPor(texto, t.atacante.nome, false) : esperar(texto);
    else {
      const rolar = golpear(abertos.map((x) => ({ alvo: x, regiao: regiaoDe(x) })), "Rolar o dano", "rolar-dano");
      const comRegiao = !varios && !a.bloqueou && !a.naCobertura;
      baixo = <>
        {comRegiao && <div className="inf ondx"><span className="rot2">Onde acertou</span>{seletorDeRegiao(a, "Onde acertou")}<Vao />
          <span className="fdnx"><b>{formulaDe(a)}</b>dano{a.nomeDoTipo ? ` ${a.nomeDoTipo}` : ""}</span>{!trocaODado && rolar}</div>}
        {(trocaODado || !comRegiao) && <div className="inf">{comSobrecarga}<Vao />{rolar}</div>}
      </>;
    }
  }

  /** As defesas de um alvo lado a lado, com o que cada uma daria, e a Reação à parte. */
  const defesasDe = (x: AlvoDaTroca) => {
    if (corrige && corrigivel(x)) {
      const c = x.correcao!, total = c.grau === 3, agora = { ...comoFicou(x), ...(total ? { cobertura: 0 as Grau } : {}) };
      return {
        reacao: agora.reacao, semReacao: !temReacao(x) && !agora.reacao, trocar: () => mudarDefesa(x, { ...agora, reacao: !agora.reacao }),
        opcoes: c.opcoes.map((o) => ({ tipo: o.tipo, marcada: o.tipo === c.tipo, escolher: () => mudarDefesa(x, { ...agora, defesa: o.tipo }),
          total: c.dado + o.bonus + somar(ajustesDaDefesa({ ...agora, escudo: c.escudo, ignoraParcial: t.parcelas.some((q) => q.nome === "Prumo") })) })),
      };
    }
    const r = automatica(x) ? respostaDe(x) : null;
    if (!r?.defesa || r.cobertura === 3) return null;
    const mudar = (m: { defesa?: TipoDeDefesa; reacao?: boolean }) => setTrocadas((e) => ({ ...e, [x.workflowId]: { ...e[x.workflowId], ...m } }));
    return {
      reacao: r.reacao, semReacao: !temReacao(x), trocar: () => mudar({ reacao: !r.reacao }),
      opcoes: opcoesDe(x).map((o) => ({ tipo: o.tipo, marcada: o.tipo === r.defesa, escolher: () => mudar({ defesa: o.tipo }), total: x.proposta!.dado + o.bonus + somar(ajustesDaDefesa({ ...r, ...daCobertura(x) })) })),
    };
  };

  const linhaDeAlvo = (x: AlvoDaTroca) => {
    const y = ler(x), quem = y.defesa?.por ?? x.alvo, defesas = defesasDe(x);
    const decidir = fase === "defesa" && x.fase === "defesa" && !automatica(x) && (tela.meu(x.alvo) || (narrador && respondendo)) && !sozinho(x);
    const usa = temReacao(x), golpe = fase === "regiao" && x.fase === "regiao" && decide && !corrige && !x.bloqueou && !x.naCobertura;
    const dano = x.aplicado ? (x.aplicado.desfeito ? 0 : ver(quem) ? x.aplicado.final : x.dano) : x.dano;
    const saiu = y.acertou ? "Atingido" : y.bloqueou ? "Bloqueou" : x.naCobertura ? "Coberto" : "Escapou";
    return (
      <div key={x.workflowId} className="mrw" style={corDe(x.alvo)}>
        <Rosto l={x.alvo} tokens={tokens} />
        <span className="nmx"><b>{x.alvo.nome}</b>
          {defesas ? (
            <span className="lsb">
              <button type="button" className="u sw2 swr" aria-pressed={defesas.reacao} disabled={defesas.semReacao || tela.ocupada} onClick={defesas.trocar}><i />Reação</button>
              <small className={y.acertou ? "at" : "es"}>{y.defesa?.nome === COBERTURA_TOTAL ? COBERTURA_TOTAL : saiu}</small>
            </span>
          ) : <small>{y.defesa ? [y.defesa.nome, y.defesa.total ?? "", y.defesa.por ? `· ${y.defesa.por.nome}` : ""].filter((q) => q !== "").join(" ") : plural(x.disparos, "disparo", "disparos")}</small>}
        </span>
        <span className="vao" />
        {defesas && (
          <div className={defesas.opcoes.length > 2 ? "seg sgr sgd tres" : "seg sgr sgd"} role="group" aria-label={`Defesa de ${x.alvo.nome}`}>
            {defesas.opcoes.map((o) => <button key={o.tipo} type="button" className="u" aria-pressed={o.marcada} disabled={tela.ocupada} onClick={o.escolher}>{NOME_DA_DEFESA[o.tipo]}<em>{o.total}</em></button>)}
          </div>
        )}
        {golpe && seletorDeRegiao(x, `Onde acertou ${x.alvo.nome}`)}
        {y.defesa && !defesas && !golpe && <span className={y.acertou ? "vv" : "vv ok"}>{saiu}</span>}
        {y.defesa && !defesas && !golpe && (dano !== null || (!y.acertou && !y.bloqueou)) && <span className="d2">{dano ? `–${dano}` : "0"}<small>dano{dano && x.partes.length ? ` ${lista(x.partes.map((p) => p.tipo))}` : ""}</small></span>}
        {decidir && opcoesDe(x).map((o) => (
          <BotaoDeRolar key={o.tipo} className="u opc" disabled={tela.ocupada} mao={maoDaDefesa(x.alvo.tokenId)} onRolar={(f) => void tela.defender(t, [{ alvo: x, resposta: { defesa: o.tipo, reacao: usa, ajuste: 0 } }], f)}>{NOME_DA_DEFESA[o.tipo]}<em>{minimo(o, usa, somaDaCobertura(x))}</em></BotaoDeRolar>
        ))}
        {decidir && <button type="button" className="u opc" disabled={tela.ocupada} onClick={() => void tela.defender(t, [{ alvo: x, resposta: { defesa: null, reacao: false, ajuste: 0 } }], 0)}>Nada</button>}
      </div>
    );
  };

  const margem = !varios && l.margem !== null ? { ...nomeDaMargem(l.margem, l.bloqueou), n: sinal(l.margem) } : null;
  const recolher = espera && recolhida && !magicas && !onFechar;
  return (
    <div {...lugar} className={recolher ? "fa mn" : onFechar ? "fa cx" : "fa"} role="status" data-testid="combate-troca" data-fase={fase} onPointerEnter={() => tela.segurar(true)} onPointerLeave={() => tela.segurar(corrige)}>
      {onFechar && <FecharFaixa onFechar={onFechar} />}
      {espera && !magicas && !onFechar && <button type="button" className="u rcl" aria-label={recolhida ? "Abrir" : "Recolher"} onClick={onRecolher}>{recolhida ? <ChevronUp size={15} strokeWidth={2.4} /> : <ChevronDown size={15} strokeWidth={2.4} />}</button>}
      <div className="jb"><div className="ji">
        <div className={varios ? "duo vs tc" : "duo"}>
          <Lado l={t.atacante} sub={t.arma.replace(/\s*\([^()]*\)$/, "")} resto={disparos > 1 ? ` · ${disparos} disparos` : undefined} dado={t.dado} sobrecarga={t.sobrecarga?.estado === "usada"} parcelas={t.parcelas} total={String(t.total)} forte={varios || vence !== false} tokens={tokens} />
          {varios ? <div className="mts">{t.alvos.map(linhaDeAlvo)}</div> : (
            <>
              <div className="cen" style={estiloVar({ "--ac": margem?.cor ?? "#54758a" })}>{margem ? <><b>{margem.n}</b><span>{margem.nome}</span></> : <Swords size={26} strokeWidth={1.6} aria-hidden="true" />}</div>
              <Lado direita l={l.defesa?.por ?? a.alvo} dado={l.defesa?.dado ?? null} parcelas={l.defesa?.parcelas ?? []} forte={vence === false} tokens={tokens}
                sub={l.defesa ? l.defesa.nome + (l.defesa.por ? ` por ${a.alvo.nome}` : "") : a.bloqueioFalhou ? `${a.bloqueioFalhou.nome} não conseguiu bloquear` : inconsciente(a.alvo) ? "Inconsciente" : a.sobressalto && !a.sobressalto.aberto && !a.sobressalto.passou ? `Sobressalto não bastou: ${a.sobressalto.total}` : "Ainda sem defesa"}
                total={l.defesa ? (l.defesa.total === null ? "–" : String(l.defesa.total)) : ""} />
            </>
          )}
        </div>
        {magicas}
        {!(magicas && espera) && baixo}
      </div></div>
    </div>
  );
}
