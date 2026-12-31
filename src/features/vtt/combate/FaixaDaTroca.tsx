"use client";

/** A troca de ataque e defesa, igual para a mesa toda; os botões só aparecem para quem decide. */

import { FecharFaixa } from "./AbasDasFaixas";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Minus, Plus, Shield, SlidersHorizontal, Swords, Undo2, Wind, type LucideIcon } from "lucide-react";
import { BODY_REGIONS, type BodyRegion, damageDice, resolveMarginBand } from "@/lib/character/attack";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import type { DefesaDisponivel } from "../acoes/trocaActions";
import { BotaoDoDadoDeSobrecarga } from "./BotaoDeSurto";
import { maoDoTeste } from "./dadoDeSobrecarga";
import { useRecursosDoToken } from "./CartaoDeRecursos";
import { IconeDaRegiao } from "./Armadura";
import { protecaoReduz } from "@/lib/vtt/armadura";
import { useDicaPortal } from "../painel/ui/DicaPortal";
import { BotaoDeRolar } from "./mao";
import { ehFora } from "./fora";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { Retrato, corDoLado, estiloVar } from "./pecas";
import {
  type AlvoDaTroca, type DefesaFeita, type Lutador, type OpcaoDeDefesa, type Parcela, type TipoDeDefesa, type Troca,
  COBERTURA_TOTAL, SEM_DEFESA, quemDefendeu, cdDoAtaqueValida, nomeDaDefesa, ajustesDaDefesa, dadosDosExtras, desfecho, emComum, extrasDosGolpes, maisNoDano, modificadorDaDefesa, nomeDaMargem, podeTrocarODado, semDefesaPossivel, somar,
} from "./troca";
import { type Grau, NOMES_DA_COBERTURA, ajusteDaCobertura } from "./cobertura";
import { type LadoDoCorpo, ROTULO_DO_FERIMENTO, estaForaDeAcao, nomeDaQueda, nomeSemSentidos } from "./estado";
import { ignoraParcial, reparteOsDesvios } from "./familias";
import { quaisDisparos, vagasDecididas } from "./serpentina";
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

function Passo({ valor, rotulo, tam = 13, parado, onMudar }: { valor: string | number; rotulo: string; tam?: number; parado?: boolean; onMudar: (d: 1 | -1) => void }) {
  return (
    <span className="stp">
      <button type="button" className="u" aria-label={`Diminuir ${rotulo}`} disabled={parado} onClick={() => onMudar(-1)}><Minus size={tam} strokeWidth={2.2} /></button>
      <b>{valor}</b>
      <button type="button" className="u" aria-label={`Aumentar ${rotulo}`} disabled={parado} onClick={() => onMudar(1)}><Plus size={tam} strokeWidth={2.2} /></button>
    </span>
  );
}
export { Passo };

/** A CD do ataque: – e +, ou clicar no número e digitar. Enter ou sair do campo grava, Esc desiste. */
export function CampoDaCd({ valor, parado, onMudar, onDigitando }: { valor: number; parado: boolean; onMudar: (n: number) => void; onDigitando: (sim: boolean) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  /** O que foi digitado fica à vista enquanto a mesa grava. */
  const [enviado, setEnviado] = useState<number | null>(null);
  const desiste = useRef(false), mostra = texto ?? String(enviado ?? valor);
  useEffect(() => { if (!parado) setEnviado(null); }, [valor, parado]);
  const sair = () => {
    const n = Number(texto);
    if (!desiste.current && texto && n !== valor && cdDoAtaqueValida(n)) { setEnviado(n); onMudar(n); }
    desiste.current = false; setTexto(null); onDigitando(false);
  };
  const passo = (d: 1 | -1) => { if (cdDoAtaqueValida(valor + d)) onMudar(valor + d); };
  return (
    <span className="stp cda" data-testid="troca-cd">
      <button type="button" className="u" aria-label="Diminuir CD" disabled={parado} onClick={() => passo(-1)}><Minus size={11} strokeWidth={2.2} /></button>
      <label onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>CD
        <input value={mostra} inputMode="text" autoComplete="off" maxLength={3} aria-label="CD do ataque" readOnly={parado && texto === null} style={{ width: `${Math.max(2, mostra.length)}ch` }}
          onFocus={(e) => { if (parado) return; setTexto(String(valor)); onDigitando(true); const campo = e.currentTarget; requestAnimationFrame(() => campo.select()); }}
          onChange={(e) => setTexto(e.target.value.replace(/[^\d-]/g, "").replace(/(?!^)-/g, ""))} onBlur={sair}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") desiste.current = true; if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); } }} />
      </label>
      <button type="button" className="u" aria-label="Aumentar CD" disabled={parado} onClick={() => passo(1)}><Plus size={11} strokeWidth={2.2} /></button>
    </span>
  );
}

/** O balão sai por portal, para não ser cortado na borda da mesa; quem ouve o mouse é a moldura, porque botão desligado não avisa. */
function RegiaoComDica({ texto, children }: { texto: string; children: ReactNode }) {
  const { alvo, dica } = useDicaPortal(texto, { frase: true });
  return <span className="rgo" {...alvo}>{children}{dica}</span>;
}

/** "Onde acertou": cada botão traz a peça que o alvo veste ali. A MIT aparece para o narrador e quando o alvo é PJ; do PN, o jogador vê só o ícone. */
function SeletorDeRegiao({ x, rotulo, escolhida, onEscolher, campaignId, narrador, onErro, comTeste }: { x: AlvoDaTroca; rotulo: string; escolhida: BodyRegion | null; onEscolher: (r: BodyRegion) => void; campaignId: string; narrador: boolean; onErro: (e: string) => void; comTeste: boolean }) {
  const lida = useRecursosDoToken(campaignId, narrador && x.alvo.pn ? x.alvo.tokenId : null, 0, onErro).dados?.armadura?.pecas;
  const veste = (r: BodyRegion): { mit: number | null; protecao: string | null } | null => {
    const p = lida?.[r], g = x.armadura?.[r];
    return p ? { mit: p.mit, protecao: p.protecao } : g === true ? { mit: null, protecao: null } : g ?? null;
  };
  return (
    <div className="seg sgr bsg" role="group" aria-label={rotulo}>{BODY_REGIONS.map((r) => {
      const v = veste(r), semEfeito = v ? protecaoReduz(v.protecao, x.danoCru.tipo, x.danoCru.subtipo) === false : false;
      const livre = x.regioes.includes(r);
      const dica = !livre ? `Este acerto não pega ${REGIAO[r][1]}` : !v ? "Sem armadura" : v.mit === null ? "Tem armadura" : semEfeito ? "A armadura não reduz este dano" : v.mit <= 0 ? "Armadura com 0 de MIT" : `A armadura reduz o dano em ${v.mit}`;
      return (
        <RegiaoComDica key={r} texto={dica}><button type="button" className={v ? "u" : "u sva"} aria-pressed={r === escolhida} disabled={!x.regioes.includes(r)} onClick={() => onEscolher(r)} data-testid={comTeste ? `troca-regiao-${r}` : undefined}
          aria-label={v ? `${REGIAO[r][0]}: ${v.mit === null ? "com armadura" : `${v.mit} de MIT${semEfeito ? ", não reduz este dano" : ""}`}` : `${REGIAO[r][0]}: sem armadura`}>
          {v ? <IconeDaRegiao regiao={r} tam={15} /> : <span className="rsc"><IconeDaRegiao regiao={r} tam={15} /></span>}{REGIAO[r][0]}{v && v.mit !== null && <em className={`${v.mit <= 0 ? "z" : ""}${semEfeito ? " nr" : ""}`}>{v.mit}</em>}
        </button></RegiaoComDica>
      );
    })}</div>
  );
}

export const Espera = ({ children }: { children: ReactNode }) => <span className="agu2"><i />{children}</span>;
export const Vao = () => <span className="vao" />;

/** O que a defesa daria com estas escolhas: é o que o narrador vê antes de liberar. */
interface Leitura { defesa: DefesaFeita | null; margem: number | null; acertou: boolean; bloqueou: boolean; regioes: BodyRegion[] }

export function FaixaDaTroca({ tela, troca: t, trilha, narrador, tokens, campaignId, onMudarDesvio, onDesviarPor, recolhida, magicas, feitas, livre, onRecolher, onFechar, onComecar, onErro }: {
  tela: TrocaNaTela; troca: Troca; trilha: EstadoTrilha; narrador: boolean; tokens: ReadonlyMap<string, TokenApresentacao>; campaignId: string;
  /** Trajetória Serpentina: volta a escolher para onde desvia. */ onMudarDesvio?: () => void; /** O narrador escolhe o desvio por quem atacou. */ onDesviarPor?: () => void;
  recolhida: boolean; /** Prumo e Sobressalto de quem olha. */ magicas?: ReactNode; /** Hesitação e Pacote já usados. */ feitas?: ReactNode; livre: Livre | null; onRecolher: () => void; /** O X: tira da frente, sem decidir nada. */ onFechar?: () => void;
  /** Narrador, sem combate: começa um com quem está nesta troca. */ onComecar?: () => void; onErro: (e: string) => void;
}) {
  const [respondendo, setRespondendo] = useState(false);
  const [reacao, setReacao] = useState(true);
  const [ajuste, setAjuste] = useState(0);
  const [ajustando, setAjustando] = useState(false);
  /** `null` = a que o mapa mostra. */
  const [cobertura, setCobertura] = useState<Grau | null>(null);
  const [membro, setMembro] = useState<LadoDoCorpo>("direito");
  const [trocadas, setTrocadas] = useState<Record<string, { defesa?: TipoDeDefesa; reacao?: boolean }>>({});
  /** Narrador: a CD de quem não se defende, antes de liberar. */
  const [cds, setCds] = useState<Record<string, number>>({}), [digitando, setDigitando] = useState(false);
  const [regioes, setRegioes] = useState<Record<string, BodyRegion>>({});
  /** Narrador: trocando a defesa que o PN já fez. */
  const [corrigindo, setCorrigindo] = useState(false), corrigindoRef = useRef(false);
  corrigindoRef.current = corrigindo;
  const lugar = useLugarDaFaixa(livre), fora = ehFora(trilha);
  const { fase } = t, varios = t.alvos.length > 1, a = t.alvos[0], minhaVez = tela.meu(t.atacante), decide = minhaVez || (narrador && respondendo);
  useEffect(() => { setRespondendo(false); setReacao(true); setAjuste(0); if (!corrigindoRef.current) setAjustando(false); setCobertura(null); }, [t.grupoId, fase]);
  useEffect(() => { setCorrigindo(false); setAjustando(false); }, [t.grupoId]);
  const trocaODado = podeTrocarODado(t) && decide;
  /** Quem se defendeu e escolhe o dado nesta tela, um de cada vez. */
  const escolhem = fase === "escolha" ? t.alvos.filter((x) => x.escolhe) : [], daVez = escolhem.find((x) => tela.meu(quemDefendeu(x))) ?? (narrador && respondendo ? escolhem[0] : undefined);
  const fichaDe = trocaODado ? t.atacante.tokenId : daVez ? quemDefendeu(daVez).tokenId : null;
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
  const prende = corrige || digitando;
  useEffect(() => { if (!prende) return; segurar(true); return () => segurar(false); }, [prende, segurar]);
  // A faixa que sai debaixo do ponteiro não avisa a saída: sem isto, o tempo ficaria parado para a próxima.
  useEffect(() => () => segurar(false), [segurar]);
  const grauDe = (x: AlvoDaTroca): Grau => (varios ? null : cobertura) ?? tela.noMeio(t, x).grau;
  const daCobertura = (x: AlvoDaTroca) => ({ cobertura: grauDe(x), escudo: tela.opcoes(x)?.alvo?.escudo ?? 0 as const, ignoraParcial: ignoraParcial(t.armaUsada?.slug, t.parcelas) });
  const somaDaCobertura = (x: AlvoDaTroca) => somar(ajustesDaDefesa({ reacao: true, ajuste: 0, ...daCobertura(x) }));
  const temReacao = (x: AlvoDaTroca) => conta(x.alvo).livres >= (x.duas ? 2 : 1);
  const respostaDe = (x: AlvoDaTroca): Resposta => {
    const e = trocadas[x.workflowId] ?? {};
    return { defesa: x.proposta ? e.defesa ?? x.proposta.tipo : null, reacao: !!x.proposta && (e.reacao ?? x.proposta.reacao) && temReacao(x), ajuste: varios ? 0 : ajuste, cobertura: grauDe(x), cd: cds[x.workflowId] };
  };
  const cdDe = (x: AlvoDaTroca) => (automatica(x) ? cds[x.workflowId] : undefined) ?? x.cd;
  const ler = (x: AlvoDaTroca): Leitura => {
    if (!automatica(x)) return { defesa: x.defesa, margem: x.margem, acertou: x.acertou, bloqueou: x.bloqueou, regioes: x.regioes };
    const r = respostaDe(x), op = opcoesDe(x).find((o) => o.tipo === r.defesa);
    if (r.cobertura === 3) return { margem: null, acertou: false, bloqueou: false, regioes: [], defesa: { tipo: null, nome: COBERTURA_TOTAL, dado: null, parcelas: [], total: null, reacao: false, por: null } };
    if (!x.proposta || !op) {
      const parcelas = ajusteDaCobertura(grauDe(x), 0, daCobertura(x).ignoraParcial);
      return { ...desfecho(x.total, null, false, { cd: cdDe(x) + somar(parcelas), podeErrar: x.podeErrar }), defesa: { tipo: null, nome: SEM_DEFESA, dado: null, parcelas, total: null, reacao: false, por: null } };
    }
    const parcelas = [...op.parcelas, ...ajustesDaDefesa({ ...r, ...daCobertura(x) })], total = x.proposta.dado + somar(parcelas);
    return { ...desfecho(x.total, { tipo: op.tipo, total }), defesa: { tipo: op.tipo, nome: nomeDaDefesa(op), dado: x.proposta.dado, parcelas, total, reacao: r.reacao, por: null } };
  };
  const lida = ler(a), l: Leitura = semDefesaPossivel(lida.defesa?.nome) ? { ...lida, margem: null } : lida, vence = l.margem === null ? null : !l.bloqueou && l.margem >= 0;
  const caiu = (x: Lutador): string | null => { const e = trilha.participantes.find((q) => q.id === x.tokenId)?.estado; return e && estaForaDeAcao(e) ? nomeDaQueda(e) : tokens.get(x.tokenId)?.condicoes?.includes("inconsciente") ? nomeSemSentidos(e ?? {}) : null; };
  // O desvio é o mesmo disparo, e a área é um golpe só.
  const disparos = t.alvos.some((x) => x.habilidade?.escolhas.length) && t.alvos.every((x) => x.disparos === 1) ? 1 : t.alvos.reduce((s, x) => s + (x.habilidade?.desvioDe ? 0 : x.disparos), 0);
  const ver = (x: Lutador) => narrador || !x.pn;
  /** Contra o que o ataque valeu, quando ninguém se defendeu. O narrador muda até o dano sair. */
  const contraCd = (x: AlvoDaTroca, y: Leitura) => {
    if (y.defesa?.nome !== SEM_DEFESA) return null;
    const cd = cdDe(x), muda = narrador && !x.encerrado && x.dano === null && !x.aplicado, mudar = (n: number) => {
      if (automatica(x)) setCds((e) => ({ ...e, [x.workflowId]: n })); else void tela.mudarCd(x, n);
    };
    return {
      total: cd + somar(y.defesa.parcelas),
      nota: <>{muda ? <CampoDaCd valor={cd} parado={tela.ocupada} onMudar={mudar} onDigitando={setDigitando} /> : <span>CD <b>{cd}</b></span>}
        {y.defesa.parcelas.map((p) => <span key={p.nome}>+ {p.nome} <b>{p.valor}</b></span>)}</>,
    };
  };

  // ── Peças da linha de baixo ───────────────────────────────────────
  const botaoRecusar = (baixo?: boolean) => <button type="button" className={baixo ? "botao botao--neutro botao--outline botao--m" : "botao botao--neutro botao--outline"} disabled={tela.ocupada} onClick={() => void tela.cancelar(t)}>Recusar</button>;
  /** `gastou`: o que esta defesa já levou, e volta se a chave desligar. */
  const chaveDaReacao = (quem: Lutador, usa: boolean, onTrocar: () => void, preco: number, gastou = 0) => {
    // Sem rodada, a Reação não acaba: não há o que escolher.
    if (fora) return <Vao />;
    const { total, livres: sobram } = conta(quem), livres = sobram + gastou;
    return (
      <button type="button" className="u sw2" aria-pressed={usa} disabled={livres < preco || tela.ocupada} onClick={onTrocar} data-testid="troca-reacao">
        <i /><span className="x">Reação<span className="rq">{Array.from({ length: total }, (_, i) => <i key={i} className={i < sobram ? "c" : ""} />)}</span></span>
      </button>
    );
  };
  const botaoAjuste = <button type="button" className="botao botao--neutro botao--icone ajb" aria-label="Ajustar rolagem" aria-expanded={ajustando} onClick={() => setAjustando((v) => !v)}><SlidersHorizontal size={20} strokeWidth={1.8} /></button>;
  const graus: Grau[] = narrador ? [0, 1, 2, 3] : [0, 1, 2];
  /** `parado`: na correção cada clique já grava, e o seguinte espera o anterior. */
  const linhaDeAjuste = (qual: Grau, mod: number, onGrau: (g: Grau) => void, onMod: (n: number) => void, parado = false) => ajustando && (
    <div className="inf p" style={{ justifyContent: "flex-end", paddingRight: 14 }}>
      {!t.corpoACorpo && <><span className="rot2" style={{ marginLeft: 10 }}>Cobertura</span>
        <div className="seg cbs" role="group" aria-label="Cobertura">{graus.map((g) => <button key={g} type="button" className="u" aria-pressed={qual === g} disabled={parado} onClick={() => onGrau(g)} data-testid={`troca-cobertura-${g}`}>{NOMES_DA_COBERTURA[g]}</button>)}</div><Vao /></>}
      <span className="rot2">Modificador</span><Passo valor={mod ? sinal(mod) : "0"} rotulo="modificador" parado={parado} onMudar={(d) => onMod(Math.max(-20, Math.min(20, mod + d)))} />
    </div>
  );
  const linhaDoAjuste = linhaDeAjuste(grauDe(a), ajuste, setCobertura, setAjuste);
  const modificador = (o: OpcaoDeDefesa, usa: boolean, mais = 0) => sinal(modificadorDaDefesa(o.bonus + mais, usa));
  const maoDaDefesa = (q: DefesaDisponivel | null | undefined, tokenId: string) => ({ tokenId, dados: maoDoTeste(COR_DO_DADO.defesa, q?.magista) });
  const doAliado = (x: AlvoDaTroca) => tela.opcoes(x)?.aliados.map((q) => (
    <BotaoDeRolar key={q.tokenId} className="botao dfs pj" disabled={tela.ocupada} mao={maoDaDefesa(q, q.tokenId)} data-testid="troca-proteger"
      onRolar={(f) => void tela.defender(t, [{ alvo: x, resposta: { defesa: "bloquear", reacao: true, ajuste: 0, porTokenId: q.tokenId } }], f)}>
      <Shield size={19} strokeWidth={1.7} />Bloquear por {x.alvo.nome}<em>{modificador(q.opcoes[0], true)}</em>
    </BotaoDeRolar>
  )) ?? [];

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
            const Icone = ICONE[o.tipo];
            return (
              <BotaoDeRolar key={o.tipo} className="botao dfs" disabled={tela.ocupada} mao={maoDaDefesa(tela.opcoes(x)?.alvo, x.alvo.tokenId)} onRolar={(f) => responder(o.tipo, f)} data-testid={`troca-${o.tipo}`}>
                <Icone size={19} strokeWidth={1.7} />{nomeDaDefesa(o)}<em>{modificador(o, usa, ajuste + somaDaCobertura(x))}</em>
              </BotaoDeRolar>
            );
          })}
          {total ? <button type="button" className="botao botao--solid" disabled={tela.ocupada} onClick={() => responder(null, 0)} data-testid="troca-liberar">Liberar</button>
            : <button type="button" className="botao botao--neutro botao--outline dfs" disabled={tela.ocupada} onClick={() => responder(null, 0)} data-testid="troca-nao-defender">Não defender</button>}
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
                <Icone size={19} strokeWidth={1.7} />{nomeDaDefesa(o)}<em>{x.proposta!.dado + o.bonus + somar(ajustesDaDefesa({ ...r, ...daCobertura(x) }))}</em>
              </button>
            );
          })}
          {x.proposta && botaoAjuste}
          <Vao />
          {botaoRecusar()}
          <button type="button" className="botao botao--solid" disabled={tela.ocupada} onClick={() => void tela.liberar(t, [{ alvo: x, resposta: r }])} data-testid="troca-liberar">Liberar</button>
        </div>
        {x.proposta && linhaDoAjuste}
      </>
    );
  };

  // Depois da defesa: cada clique já vale, com o mesmo dado, até o dano sair.
  const comoFicou = (x: AlvoDaTroca): Correcao => { const c = x.correcao!; return { defesa: c.tipo ?? c.era.tipo ?? c.opcoes[0].tipo, reacao: c.grau === 3 ? c.era.reacao : !!x.defesa?.reacao, ajuste: c.ajuste, cobertura: c.grau }; };
  const mudarDefesa = (x: AlvoDaTroca, m: Partial<Correcao>) => void tela.corrigir(t, x, { ...comoFicou(x), ...m });
  const botaoCorrigir = daParaCorrigir && !corrige && <button type="button" className="botao botao--neutro botao--m" onClick={() => setCorrigindo(true)} data-testid="troca-corrigir">Corrigir defesa</button>;
  const fecharCorrecao = <>{t.alvos.every((x) => x.dano === null) && botaoRecusar()}<button type="button" className="botao botao--solid" onClick={() => { setCorrigindo(false); setAjustando(false); }} data-testid="troca-corrigida">Pronto</button></>;
  const corrigir = (x: AlvoDaTroca) => {
    const c = x.correcao!, agora = comoFicou(x), preco = x.duas ? 2 : 1, total = c.grau === 3;
    const resultadoCom = (o: OpcaoDeDefesa) => c.dado + o.bonus + somar(ajustesDaDefesa({ ...agora, escudo: c.escudo, ignoraParcial: ignoraParcial(t.armaUsada?.slug, t.parcelas) }));
    return (
      <>
        <div className="inf">
          {!total && chaveDaReacao(x.alvo, agora.reacao, () => mudarDefesa(x, { reacao: !agora.reacao }), preco, agora.reacao ? preco : 0)}
          {!total && c.opcoes.map((o) => {
            const Icone = ICONE[o.tipo];
            return (
              <button key={o.tipo} type="button" className="u opc t t2o" aria-pressed={o.tipo === c.tipo} disabled={tela.ocupada} onClick={() => mudarDefesa(x, { defesa: o.tipo })} data-testid={`troca-corrigir-${o.tipo}`}>
                <Icone size={19} strokeWidth={1.7} />{nomeDaDefesa(o)}<em>{resultadoCom(o)}</em>
              </button>
            );
          })}
          {botaoAjuste}
          <Vao />
          {fecharCorrecao}
        </div>
        {linhaDeAjuste(c.grau, c.ajuste, (cobertura) => mudarDefesa(x, { cobertura }), (n) => mudarDefesa(x, { ajuste: n }), tela.ocupada)}
      </>
    );
  };

  const golpear = (golpes: { alvo: AlvoDaTroca; regiao: BodyRegion | null }[], conteudo: ReactNode, id: string) => {
    const somam = extrasDosGolpes(t.alvos, golpes.map((g) => g.alvo)), dados = golpes.flatMap((g, k) => { const d = damageDice(g.alvo.danoFormula, g.regiao !== null && (g.alvo.margem ?? 0) >= 7); return [...(d ? Array.from({ length: d.quantidade }, () => d.lados) : []), ...dadosDosExtras(somam[k])].map((lados) => ({ lados, cor: COR_DO_DADO.dano })); });
    return (
      <BotaoDeRolar key={id} className="botao botao--solid" disabled={tela.ocupada} mao={dados.length ? { tokenId: t.atacante.tokenId, dados } : undefined}
        onRolar={(f) => void tela.dano(t, golpes, f)} data-testid={`troca-${id}`}>{conteudo}</BotaoDeRolar>
    );
  };
  const dadoDoCritico = (x: AlvoDaTroca) => { const d = (x.margem ?? 0) >= 7 ? damageDice(x.danoFormula, true) : null; return d ? ` + 1d${d.lados}` : ""; };
  const regiaoDe = (x: AlvoDaTroca) => (x.bloqueou || x.naCobertura ? null : x.regioes.find((r) => r === regioes[x.workflowId]) ?? (x.regioes.includes("tronco") ? "tronco" : x.regioes[0]));
  const seletorDeRegiao = (x: AlvoDaTroca, rotulo: string) => (
    <SeletorDeRegiao key={x.workflowId} x={x} rotulo={rotulo} escolhida={regiaoDe(x) ?? null} onEscolher={(r) => setRegioes((e) => ({ ...e, [x.workflowId]: r }))} campaignId={campaignId} narrador={narrador} onErro={onErro} comTeste={!varios} />
  );
  /** A conta do dano já com a margem: "1d6 + 2". */
  const formulaDe = (x: AlvoDaTroca) => x.danoFormula && (maisNoDano(x.danoFormula, resolveMarginBand(x.margem ?? 0).flatModifier) + dadoDoCritico(x)).replace(/\s*([+-])\s*/g, (_, s: string) => (s === "-" ? " – " : " + "));

  const gasto = <>{!fora && <span>Gasta <em>{t.pa} PA</em></span>}{t.municao > 0 && <span>{fora ? "Gasta" : "e"} <em>{plural(t.municao, "munição", "munições")}</em></span>}</>;
  // "de dano cortante e ígneo"; com mais de um tipo, quanto veio de cada.
  const deDano = (x: AlvoDaTroca) => `de dano${x.partes.length ? ` ${lista(x.partes.map((p) => p.tipo))}` : ""}`;
  const resultado = () => {
    if (t.engasgou) return <span className="dnn"><b className="z">0</b><span><b>{t.atacante.nome} não tem o PA a mais, e a ação falha</b><small>{gasto}</small></span></span>;
    if (varios) {
      const nomes = t.alvos.filter((x) => { const y = ler(x); return y.acertou || y.bloqueou; }).map((x) => (ler(x).defesa?.por ?? x.alvo).nome);
      return <span className="dnn"><span><b>{nomes.length ? `${lista(nomes)} ${nomes.length > 1 ? "atingidos" : "atingido"}` : "Ninguém foi atingido"}</b><small>{gasto}</small></span></span>;
    }
    // Com dano, a faixa já saiu: o número está no mapa e a conta, no chat.
    const fez = l.defesa?.nome === COBERTURA_TOTAL ? "A cobertura segurou" : l.defesa?.nome === SEM_DEFESA ? `${t.atacante.nome} errou` : `${(l.defesa?.por ?? a.alvo).nome} ${l.defesa?.tipo === "aparar" ? "aparou" : l.defesa?.tipo === "bloquear" ? "bloqueou" : "esquivou"}`;
    return <span className="dnn"><b className="z">0</b><span><b>{fez}</b><small>{gasto}</small></span></span>;
  };

  // ── Linha de baixo, conforme a fase e quem olha ───────────────────
  const soEspera = (texto: string): ReactNode => (minhaVez && fase === "defesa" && t.alvos.every((x) => x.fase === "defesa")
    ? <div className="inf p" style={{ justifyContent: "space-between", paddingLeft: 24 }}><Espera>{texto}</Espera><button type="button" className="botao botao--neutro botao--outline botao--m" disabled={tela.ocupada} onClick={() => void tela.cancelar(t)} data-testid="troca-cancelar">Cancelar</button></div>
    : <div className="inf p"><Espera>{texto}</Espera></div>);
  const responderPor = (texto: string, quem: string, recusa: boolean) => (
    <div className="inf p" style={{ justifyContent: "flex-start", paddingLeft: 24 }}><Espera>{texto}</Espera><Vao />{botaoCorrigir}
      <button type="button" className="botao botao--neutro botao--m" onClick={() => setRespondendo(true)} data-testid="troca-responder">Responder por {quem}</button>{recusa && botaoRecusar(true)}</div>
  );
  // Lado a lado, o preço é o mesmo: aparece uma vez, no último.
  /** Uma Rajada dividida pode ter um total por alvo: "8 / 7". */
  const totais = (mais = 0) => [...new Set(t.alvos.map((x) => x.total + mais))].join(" / ");
  const comSobrecarga = <>
    {trocaODado && <BotaoDoDadoDeSobrecarga de={totais()} para={totais(t.sobrecarga!.dado - t.dado)} ficha={ficha} ocupada={tela.ocupada} onUsar={() => void tela.sobrecarga(t, true, 0)} testid="troca-sobrecarga" />}
  </>;
  let baixo: ReactNode = null, espera = false;
  const esperar = (texto: string) => { espera = !minhaVez; return soEspera(texto); };

  if (corrige) baixo = varios ? <div className="inf"><Vao />{fecharCorrecao}</div> : corrigir(a);
  else if (fase === "fim") baixo = <div className="inf">{resultado()}<Vao />{botaoCorrigir}</div>;
  else if (fase === "ferimento") {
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
  } else if (fase === "escolha") {
    const total = daVez?.defesa?.total ?? 0, { nome } = quemDefendeu(daVez ?? escolhem[0]);
    baixo = !daVez ? (narrador ? responderPor(`${nome} escolhe o dado`, nome, false) : esperar(`${nome} escolhe o dado`)) : (
      <div className="inf">
        {varios && <span className="rot2">{nome}</span>}
        <button type="button" className="u opc" disabled={tela.ocupada} onClick={() => void tela.sobrecargaDaDefesa(daVez, false)} data-testid="defesa-ficar">Ficar com {total}</button>
        <BotaoDoDadoDeSobrecarga de={total} para={total - (daVez.defesa?.dado ?? 0) + daVez.sobrecarga!.dado} ficha={ficha} ocupada={tela.ocupada} onUsar={() => void tela.sobrecargaDaDefesa(daVez, true)} testid="defesa-sobrecarga" />
      </div>
    );
  } else if (fase === "sobrecarga") {
    const texto = `${t.atacante.nome} escolhe o dado`;
    baixo = !decide ? (narrador ? responderPor(texto, t.atacante.nome, false) : esperar(texto)) : (
      <div className="inf">
        <button type="button" className="u opc" disabled={tela.ocupada} onClick={() => void tela.sobrecarga(t, false, 0)} data-testid="troca-ficar">Ficar com {totais()}</button>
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
        <button type="button" className="botao botao--solid" disabled={tela.ocupada} onClick={() => void tela.liberar(t, conferidos.map((x) => ({ alvo: x, resposta: respostaDe(x) })))} data-testid="troca-liberar">Liberar</button></div>;
    } else if (narrador && pns.length > 1) {
      baixo = <div className="inf p" style={{ justifyContent: "flex-end" }}>
        <BotaoDeRolar className="botao botao--neutro botao--m" disabled={tela.ocupada} onRolar={(f) => void tela.defender(t, pns.map((x) => ({ alvo: x, resposta: { defesa: "esquivar", reacao: conta(x.alvo).livres > 0, ajuste: 0 } })), f)}>Todos esquivam</BotaoDeRolar></div>;
    } else if (!meus.length) {
      const texto = pj ? `${pj.alvo.nome} escolhe a defesa` : narrador || faltam.every(pelaMesa) ? "Os PN rolam a defesa" : "Aguardando o narrador";
      baixo = narrador && pj ? responderPor(texto, pj.alvo.nome, intocado) : esperar(texto);
    }
  } else if (fase === "regiao") {
    const texto = a.naCobertura && !varios ? `${t.atacante.nome} rola o dano` : `${t.atacante.nome} escolhe a Região`, abertos = t.alvos.filter((x) => x.fase === "regiao");
    if (onDesviarPor && !decide) {
      const texto = `${t.atacante.nome} escolhe para onde desvia`;
      baixo = narrador ? <div className="inf p" style={{ justifyContent: "flex-start", paddingLeft: 24 }}><Espera>{texto}</Espera><Vao />{botaoCorrigir}<button type="button" className="botao botao--neutro botao--m" onClick={onDesviarPor} data-testid="troca-desviar-por">Responder por {t.atacante.nome}</button></div> : esperar(texto);
    } else if (!decide) baixo = narrador ? responderPor(texto, t.atacante.nome, false) : esperar(texto);
    else {
      const rolar = golpear(abertos.map((x) => ({ alvo: x, regiao: regiaoDe(x) })), "Rolar o dano", "rolar-dano");
      const mudar = onMudarDesvio && <button type="button" className="botao botao--neutro" disabled={tela.ocupada} onClick={onMudarDesvio} data-testid="troca-mudar-desvio"><Undo2 size={14} strokeWidth={2} aria-hidden="true" />Mudar o desvio</button>;
      const comRegiao = !varios && !a.bloqueou && !a.naCobertura;
      baixo = <>
        {comRegiao && <div className="inf ondx"><span className="fdnx"><b>{formulaDe(a)}</b>dano{a.nomeDoTipo ? ` ${a.nomeDoTipo}` : ""}{a.dispersao === "longe" ? ", metade pela Dispersão" : ""}</span><Vao />
          {seletorDeRegiao(a, "Onde acertou")}{!trocaODado && rolar}</div>}
        {(trocaODado || !comRegiao || mudar) && <div className="inf">{comSobrecarga}{mudar}<Vao />{(trocaODado || !comRegiao) && rolar}</div>}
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
          total: c.dado + o.bonus + somar(ajustesDaDefesa({ ...agora, escudo: c.escudo, ignoraParcial: ignoraParcial(t.armaUsada?.slug, t.parcelas) })) })),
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

  // Se a distância mudou a conta de alguém, o total sai do lado de quem ataca e vai para a linha de cada um.
  const contas = emComum(t.alvos.map((x) => x.parcelas)), separados = contas.proprias.some((l) => l.length > 0);
  const desvios = vagasDecididas(t.alvos, reparteOsDesvios(t.armaUsada?.slug));
  const linhaDeAlvo = (x: AlvoDaTroca, i: number) => {
    const y = ler(x), quem = y.defesa?.por ?? x.alvo, defesas = defesasDe(x), semDefesa = contraCd(x, y);
    const decidir = fase === "defesa" && x.fase === "defesa" && !automatica(x) && (tela.meu(x.alvo) || (narrador && respondendo)) && !sozinho(x);
    // Quem só recebe o desvio sofre metade; em quem o tiro já acertou, o desvio soma.
    const chegam = (x.habilidade?.origens ?? []).reduce((s, o) => s + o.disparos, 0), deQual = quaisDisparos(desvios, x.alvo.tokenId);
    const doDesvio = x.habilidade?.desvioDe ? `metade ${deQual ?? "do dano"}` : chegam ? `+ metade ${deQual ?? "do dano"}` : "";
    const usa = temReacao(x), golpe = fase === "regiao" && x.fase === "regiao" && decide && !corrige && !x.bloqueou && !x.naCobertura;
    const dano = x.aplicado ? (x.aplicado.desfeito ? 0 : ver(quem) ? x.aplicado.final : x.dano) : x.dano;
    const saiu = t.engasgou ? "Sem ataque" : y.acertou ? "Atingido" : y.bloqueou ? "Bloqueou" : x.naCobertura ? "Coberto" : "Escapou";
    return (
      <div key={x.workflowId} className="mrw" style={corDe(x.alvo)}>
        <Rosto l={x.alvo} tokens={tokens} />
        {separados && <span className="t2" aria-label={`Ataque ${x.total}`} data-testid="troca-total-do-alvo">{x.total}</span>}
        <span className="nmx"><b>{x.alvo.nome}{contas.proprias[i].map((q) => <i key={q.nome}>{q.nome} {sinal(q.valor)}</i>)}</b>
          {defesas ? (
            <span className="lsb">
              {!fora && <button type="button" className="u sw2 swr" aria-pressed={defesas.reacao} disabled={defesas.semReacao || tela.ocupada} onClick={defesas.trocar}><i />Reação</button>}
              <small className={y.acertou ? "at" : "es"}>{y.defesa?.nome === COBERTURA_TOTAL ? COBERTURA_TOTAL : saiu}</small>
            </span>
          ) : semDefesa ? <span className="co">{semDefesa.nota}</span> : <small>{y.defesa ? [y.defesa.nome, y.defesa.total ?? "", y.defesa.por ? `· ${y.defesa.por.nome}` : ""].filter((q) => q !== "").join(" ") : plural(x.disparos, "disparo", "disparos")}</small>}
          {doDesvio && <small className="dsd" data-testid="troca-do-desvio">{doDesvio}</small>}
        </span>
        <span className="vao" />
        {defesas && (
          <div className={defesas.opcoes.length > 2 ? "seg sgr sgd tres" : "seg sgr sgd"} role="group" aria-label={`Defesa de ${x.alvo.nome}`}>
            {defesas.opcoes.map((o) => <button key={o.tipo} type="button" className="u" aria-pressed={o.marcada} disabled={tela.ocupada} onClick={o.escolher}>{nomeDaDefesa(o)}<em>{o.total}</em></button>)}
          </div>
        )}
        {golpe && seletorDeRegiao(x, `Onde acertou ${x.alvo.nome}`)}
        {y.defesa && !defesas && !golpe && <span className={y.acertou ? "vv" : "vv ok"}>{saiu}</span>}
        {y.defesa && !defesas && !golpe && dano !== null && (dano > 0 || y.acertou || y.bloqueou) && <span className="d2">{dano ? `–${dano}` : "0"}<small>dano{dano && x.partes.length ? ` ${lista(x.partes.map((p) => p.tipo))}` : ""}</small></span>}
        {decidir && opcoesDe(x).map((o) => (
          <BotaoDeRolar key={o.tipo} className="u opc" disabled={tela.ocupada} mao={maoDaDefesa(tela.opcoes(x)?.alvo, x.alvo.tokenId)} onRolar={(f) => void tela.defender(t, [{ alvo: x, resposta: { defesa: o.tipo, reacao: usa, ajuste: 0 } }], f)}>{nomeDaDefesa(o)}<em>{modificador(o, usa, somaDaCobertura(x))}</em></BotaoDeRolar>
        ))}
        {decidir && <button type="button" className="u opc" disabled={tela.ocupada} onClick={() => void tela.defender(t, [{ alvo: x, resposta: { defesa: null, reacao: false, ajuste: 0 } }], 0)}>Nada</button>}
      </div>
    );
  };

  const semDefesa = contraCd(a, l);
  const margem = !varios && l.margem !== null ? { ...nomeDaMargem(l.margem, l.bloqueou), n: sinal(l.margem) } : null;
  const recolher = espera && recolhida && !magicas && !onFechar;
  return (
    <div {...lugar} className={recolher ? "fa mn" : onFechar ? "fa cx" : "fa"} role="status" data-testid="combate-troca" data-fase={fase} onPointerEnter={() => tela.segurar(true)} onPointerLeave={() => tela.segurar(prende)}>
      {onComecar && <button type="button" className="botao botao--neutro botao--m botao--sobre cmc" onClick={onComecar} data-testid="troca-comecar-combate"><Swords size={14} strokeWidth={2} aria-hidden="true" />Começar combate</button>}
      {onFechar && <FecharFaixa onFechar={onFechar} />}
      {espera && !magicas && !onFechar && <button type="button" className="u rcl" aria-label={recolhida ? "Abrir" : "Recolher"} onClick={onRecolher}>{recolhida ? <ChevronUp size={15} strokeWidth={2.4} /> : <ChevronDown size={15} strokeWidth={2.4} />}</button>}
      <div className="jb"><div className="ji">
        <div className={!varios ? "duo" : t.alvos.some((x) => x.habilidade?.origens) ? "duo vs tc cds" : "duo vs tc"}>
          <Lado l={t.atacante} sub={t.arma.replace(/\s*\([^()]*\)$/, "")} resto={disparos > 1 ? ` · ${disparos} disparos` : undefined} dado={t.dado} sobrecarga={t.sobrecarga?.estado === "usada"} parcelas={contas.comuns} total={separados ? "" : String(t.total)} forte={varios || vence !== false} tokens={tokens} />
          {varios ? <div className="mts">{t.alvos.map(linhaDeAlvo)}</div> : (
            <>
              <div className="cen" style={estiloVar({ "--ac": margem?.cor ?? "#54758a" })}>{margem ? <><b>{margem.n}</b><span>{margem.nome}</span></> : <Swords size={26} strokeWidth={1.6} aria-hidden="true" />}</div>
              <Lado direita l={l.defesa?.por ?? a.alvo} dado={l.defesa?.dado ?? null} sobrecarga={a.sobrecarga?.estado === "usada"} nota={semDefesa?.nota} parcelas={l.defesa?.parcelas ?? []} forte={vence === false} tokens={tokens}
                sub={l.defesa ? l.defesa.nome + (l.defesa.por ? ` por ${a.alvo.nome}` : "") : a.bloqueioFalhou ? `${a.bloqueioFalhou.nome} não conseguiu bloquear` : caiu(a.alvo) ? caiu(a.alvo)! : a.sobressalto && !a.sobressalto.aberto && !a.sobressalto.passou ? `Sobressalto não bastou: ${a.sobressalto.total}` : "Ainda sem defesa"}
                total={l.defesa ? (semDefesa ? String(semDefesa.total) : l.defesa.total === null ? "–" : String(l.defesa.total)) : ""} />
            </>
          )}
        </div>
        {feitas}
        {magicas}
        {!(magicas && espera) && baixo}
      </div></div>
    </div>
  );
}
