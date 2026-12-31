"use client";

/** Assombrar na mesa: quem conjurou escolhe no mapa o lado da sombra, e o alvo responde no turno dele. */

import { type ReactNode, useEffect, useState } from "react";
import { EyeOff, Footprints, Ghost, Swords, Undo2 } from "lucide-react";
import type { PontoAxial } from "../dominio/escalaMapa";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { type Segmento, paraMundo } from "../dominio/visao";
import { testeDaSombraAction } from "../acoes/conjuracaoActions";
import type { CaminhoPlanejado } from "./caminho";
import { MiraDoMovimento } from "./Deslocamento";
import type { Efeito } from "./efeitos";
import { Espera, Lado, Vao } from "./FaixaDaTroca";
import { ASSOMBRAR } from "./magias";
import { BotaoDeRolar } from "./mao";
import { ladoDaSombra, pedeOLado, respostasAoSusto, sombraNaRodada, somaCognitiva } from "./mente";
import { pontoDaFuga } from "./mira";
import { type EstadoTrilha, type Participante, andarDe, encerrouTurno, saldoDePa } from "./modelo";
import { estiloVar } from "./pecas";
import type { Lutador } from "./troca";
import type { ConjuracaoNaTela } from "./useConjuracao";
import { type Livre, useLugarDaFaixa } from "./useLugarDaFaixa";

/** Quantas rodadas a sombra dura. */
const RODADAS = 3;
type Lugar = { x: number; y: number; raio: number };
const rumoEntre = (de: PontoAxial, para: PontoAxial) => { const a = paraMundo(de), b = paraMundo(para); return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI; };

/** O desenho do passo 1: a sombra em volta do alvo, no lado para onde o ponteiro aponta. */
function SombraEmVolta({ em, rumo }: { em: Lugar; rumo: number | null }) {
  const s = em.raio / 34, r = 118 * s, a = ((rumo ?? 0) * Math.PI) / 180, u = { x: Math.cos(a), y: Math.sin(a) }, no = (d: number, lado = 0) => ({ x: em.x + u.x * d * s - u.y * lado * s, y: em.y + u.y * d * s + u.x * lado * s });
  const c = no(118), de = no(92), ate = no(50), ponta = [no(44), no(54, 6), no(54, -6)], olhos = [no(111, 4), no(111, -4)];
  return (
    <svg className="cbt-caminho" aria-hidden="true" data-testid="assombrar-sombra">
      <defs><radialGradient id="cbt-sombra"><stop offset="0" stopColor="#05070c" /><stop offset=".62" stopColor="#070a12" stopOpacity=".92" /><stop offset="1" stopColor="#1a1030" stopOpacity="0" /></radialGradient></defs>
      <circle cx={em.x} cy={em.y} r={r} fill="none" stroke="#a78bfa" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="5 6" />
      {rumo !== null && <>
        <circle cx={c.x} cy={c.y} r={42 * s} fill="url(#cbt-sombra)" />
        {olhos.map((o, i) => <circle key={i} cx={o.x} cy={o.y} r={2.6 * s} fill="#d8ccff" />)}
        <line x1={de.x} y1={de.y} x2={ate.x} y2={ate.y} stroke="#c4b5fd" strokeWidth="2" strokeLinecap="round" />
        <path d={`M${ponta.map((q) => `${q.x} ${q.y}`).join("L")}Z`} fill="#c4b5fd" />
      </>}
    </svg>
  );
}

function Moldura({ testid, livre = null, children }: { testid: string; /** Onde a pessoa vai clicar. */ livre?: Livre | null; children: ReactNode }) {
  const lugar = useLugarDaFaixa(livre);
  return <div {...lugar} className="fa" role="dialog" aria-label="Assombrar" data-testid={testid}><div className="jb"><div className="ji">{children}</div></div></div>;
}

export interface LinhaNoMenu { chave: string; magia: string; nome: string; sub?: string; pa: number | null; usar: () => void }

export function useAssombrar(x: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; emAcao: Participante | null; narrador: boolean; conj: ConjuracaoNaTela; tokens: ReadonlyMap<string, TokenApresentacao>;
  /** Nada mais ocupa a faixa nem o ponteiro. */ livre: boolean; ocupada: boolean; meu: (l: Lutador) => boolean;
  centroDe: (id: string) => PontoAxial | null; paraPonto: (x: number, y: number) => PontoAxial | null; lugarNoPalco: (id: string) => Lugar | null; noPalco: (p: PontoAxial) => { x: number; y: number } | null;
  /** Em volta do alvo, onde se clica: a faixa sai de cima. */ livreEm: (id: string) => Livre | null;
  segmentos: readonly Segmento[]; planejar: (id: string, destino: PontoAxial) => CaminhoPlanejado | null; empurrar: (id: string, c: CaminhoPlanejado) => void; pousar: (id: string, destino: PontoAxial) => void; onErro: (e: string) => void;
}): { linhas: LinhaNoMenu[]; /** Está pedindo um clique no mapa. */ mirando: boolean; faixa: ReactNode; mira: ReactNode; desenho: ReactNode } {
  const { trilha, emAcao, conj, campaignId, sceneId, tokens } = x, { rodada } = trilha;
  const [depois, setDepois] = useState<ReadonlySet<string>>(new Set()), [pedido, setPedido] = useState<string | null>(null), [por, setPor] = useState<string | null>(null);
  const [fugindo, setFugindo] = useState<string | null>(null), [ponteiro, setPonteiro] = useState<PontoAxial | null>(null), [teste, setTeste] = useState<{ chave: string; cd: number; bonus: number } | null>(null);
  const deQuem = (id: string): Lutador => { const t = tokens.get(id), q = trilha.participantes.find((y) => y.id === id); return { tokenId: id, characterId: t?.characterId ?? null, nome: t?.nome ?? q?.nome ?? "Alguém", pn: (q?.lado ?? t?.lado) === "pn" }; };
  const participante = (id: string | null) => trilha.participantes.find((q) => q.id === id) ?? null;
  const sombras = trilha.modo === "combate" ? trilha.efeitos.filter((e): e is Efeito & { em: string } => e.magia === ASSOMBRAR && !!e.em) : [];

  // ── Quem conjurou: o lado ─────────────────────────────────────────
  const chaveDe = (e: Efeito) => `${e.id}:${rodada}`, comigo = (e: Efeito) => x.meu(deQuem(e.de)) || por === chaveDe(e), trocavel = (e: Efeito & { em: string }) => { const p = participante(e.em); return !!p && !encerrouTurno(p) && !(e.susto?.rodada === rodada && e.susto.resposta); };
  const oLado = sombras.find((e) => pedido === chaveDe(e) && trocavel(e)) ?? sombras.find((e) => pedeOLado(e, participante(e.em), rodada) && comigo(e) && !depois.has(chaveDe(e))) ?? null;
  /** O narrador vê que falta o lado de um PJ só quando a vez do alvo já chegou. */
  const faltaOLado = !oLado && x.narrador ? sombras.find((e) => emAcao?.id === e.em && pedeOLado(e, participante(e.em), rodada) && !comigo(e)) ?? null : null;
  // ── O alvo: a resposta ────────────────────────────────────────────
  const noTurno = emAcao && !encerrouTurno(emAcao) ? sombras.filter((e) => e.em === emAcao.id && e.susto?.rodada === rodada) : [];
  const responde = noTurno.find((e) => !e.susto!.resposta) ?? null;
  const respondida = !responde ? noTurno.find((e) => e.susto!.resposta && e.susto!.resposta !== "confrontar" && emAcao!.paGasto === (e.susto!.volta?.gasto ?? -1) && e.usadoEm !== rodada) ?? null : null;
  const dela = responde ?? respondida, quem = dela && deQuem(dela.em), minha = !!quem && (x.meu(quem) || por === `r:${chaveDe(dela!)}`);

  const chaveDoTeste = dela && minha ? chaveDe(dela) : null;
  useEffect(() => {
    if (!chaveDoTeste || !sceneId) return;
    let vale = true;
    void testeDaSombraAction({ campaignId, sceneId, efeitoId: chaveDoTeste.slice(0, chaveDoTeste.lastIndexOf(":")) }).catch(() => null).then((r) => { if (vale && r?.ok && r.dados) setTeste({ chave: chaveDoTeste, ...r.dados }); });
    return () => { vale = false; };
  }, [chaveDoTeste, campaignId, sceneId]);
  useEffect(() => { setPonteiro(null); }, [oLado?.id, fugindo]);

  const linhas: LinhaNoMenu[] = !emAcao ? [] : sombras.filter((e) => e.de === emAcao.id && trocavel(e)).map((e) => ({
    chave: `${e.id}:lado`, magia: ASSOMBRAR, nome: e.susto?.rodada === rodada ? "Mudar o lado da sombra" : "Escolher o lado da sombra", sub: deQuem(e.em).nome, pa: null, usar: () => setPedido(chaveDe(e)),
  }));
  const nada = { linhas, mirando: false, faixa: null, mira: null, desenho: null };
  if (!x.livre) return nada;

  if (oLado) {
    const c = x.centroDe(oLado.em), q = x.lugarNoPalco(oLado.em), rumo = c && ponteiro ? rumoEntre(c, ponteiro) : null, largar = () => { setPedido(null); setDepois((s) => new Set(s).add(chaveDe(oLado))); };
    return {
      linhas, mirando: true,
      faixa: <Moldura testid="assombrar-lado" livre={x.livreEm(oLado.em)}><div className="inf"><Espera>Assombrar: clique de que lado a sombra vem</Espera><Vao /><button type="button" className="botao botao--neutro botao--outline" onClick={largar} data-testid="assombrar-depois">Depois</button></div></Moldura>,
      mira: <MiraDoMovimento onApontar={(a, b) => setPonteiro(x.paraPonto(a, b))} onSair={() => setPonteiro(null)} onLargar={largar} onConfirmar={(a, b) => {
        const onde = x.paraPonto(a, b);
        if (!c || !onde || x.ocupada) return;
        setPedido(null); void conj.assustar(oLado.id, rumoEntre(c, onde));
      }} />,
      desenho: q && <SombraEmVolta em={q} rumo={rumo} />,
    };
  }
  if (faltaOLado) return { ...nada, faixa: <Moldura testid="assombrar-espera"><div className="inf p"><Espera>{deQuem(faltaOLado.de).nome} escolhe o lado da sombra</Espera><Vao /><button type="button" className="botao botao--neutro botao--m" onClick={() => setPor(chaveDe(faltaOLado))} data-testid="assombrar-por">Escolher por {deQuem(faltaOLado.de).nome}</button></div></Moldura> };
  if (!dela || !quem || !emAcao || (respondida && !minha)) return nada;

  const { rumo } = dela.susto!, c = x.centroDe(dela.em), metros = andarDe(emAcao), soma = somaCognitiva(dela, rodada) ? dela.vertente ?? 0 : 0, dadoDoSusto = `1d6${soma ? `+${soma}` : ""}`;
  const topo = (sub: string) => (
    <div className="duo">
      <Lado l={deQuem(dela.de)} sub="Assombrar" tokens={tokens} dado={null} parcelas={[]} total={teste?.chave === chaveDe(dela) ? String(teste.cd) : ""} forte />
      <div className="cen" style={estiloVar({ "--ac": "#a78bfa" })}><Ghost size={30} strokeWidth={1.5} aria-hidden="true" /><span>Rodada {Math.min(RODADAS, sombraNaRodada(dela, rodada) + 1)} de {RODADAS}</span></div>
      <Lado direita l={quem} sub={sub} tokens={tokens} dado={null} parcelas={[]} total="" forte />
    </div>
  );
  if (respondida) {
    const fugiu = respondida.susto!.resposta === "fugir", { volta } = respondida.susto!;
    return { ...nada, faixa: <Moldura testid="assombrar-feito">{topo(fugiu ? "Fugir" : "Ignorar")}
      <div className="inf p rna">{fugiu ? <Footprints size={18} strokeWidth={1.7} aria-hidden="true" /> : <EyeOff size={18} strokeWidth={1.7} aria-hidden="true" />}
        <b>{quem.nome} {fugiu ? "foge da sombra" : "ignora a sombra"}</b><small>{fugiu ? `${volta?.pago === 0 ? "" : "1 PA, "}${metros} m para longe` : `${dadoDoSusto} no fim do turno, sem Reações`}</small><Vao />
        <button type="button" className="botao botao--neutro botao--m" disabled={x.ocupada} data-testid="assombrar-desfazer" onClick={() => void conj.desfazerSusto(respondida.id).then((foi) => { if (foi && volta?.c) x.pousar(respondida.em, volta.c); })}><Undo2 size={15} strokeWidth={2} />Desfazer</button>
      </div></Moldura> };
  }
  if (!minha) return !x.narrador ? nada : { ...nada, faixa: <Moldura testid="assombrar-espera">{topo(`A sombra vem ${ladoDaSombra(rumo)}`)}<div className="inf p"><Espera>{quem.nome} responde à sombra</Espera><Vao /><button type="button" className="botao botao--neutro botao--m" onClick={() => setPor(`r:${chaveDe(dela)}`)} data-testid="assombrar-por">Responder por {quem.nome}</button></div></Moldura> };

  const custo = saldoDePa(trilha, emAcao) < 1 ? <s>1 PA</s> : "1 PA", daPara = !!c && Array.from({ length: 24 }, (_, i) => i * 15).some((d) => pontoDaFuga(c, d, rumo, metros, x.segmentos));
  const podem = respostasAoSusto(dela, rodada, daPara), n = teste?.chave === chaveDe(dela) ? Math.max(1, teste.cd - teste.bonus) : null;
  const destino = (p: PontoAxial | null) => (c && p ? pontoDaFuga(c, rumoEntre(c, p), rumo, metros, x.segmentos) : null);
  if (fugindo === dela.id && podem.includes("fugir")) {
    const fimDaqui = destino(ponteiro), para = fimDaqui && x.planejar(dela.em, fimDaqui) ? fimDaqui : null, a = c && x.noPalco(c), b = para && x.noPalco(para), raio = x.lugarNoPalco(dela.em)?.raio ?? 30, s = x.lugarNoPalco(dela.em);
    return {
      linhas, mirando: true,
      faixa: <Moldura testid="assombrar-fuga" livre={x.livreEm(dela.em)}><div className="inf"><Espera>Fugir: clique para onde, {metros} m para longe da sombra</Espera><Vao /><button type="button" className="botao botao--neutro botao--outline" onClick={() => setFugindo(null)} data-testid="assombrar-voltar">Voltar</button></div></Moldura>,
      mira: <MiraDoMovimento onApontar={(q, r) => setPonteiro(x.paraPonto(q, r))} onSair={() => setPonteiro(null)} onLargar={() => setFugindo(null)} onConfirmar={(q, r) => {
        const fim = destino(x.paraPonto(q, r)), plano = fim && x.planejar(dela.em, fim);
        if (!c || !plano || x.ocupada) return;
        setFugindo(null);
        void conj.responderSusto(dela.id, "fugir", { onde: c }).then((foi) => { if (foi) x.empurrar(dela.em, plano); });
      }} />,
      desenho: <>{s && <SombraEmVolta em={s} rumo={rumo} />}{a && b && <><svg className="cbt-caminho" aria-hidden="true"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#c4b5fd" strokeWidth="2" strokeDasharray="6 6" /></svg>
        <span className="cbt-alvo ver" style={{ left: b.x - raio, top: b.y - raio, width: raio * 2, height: raio * 2 }} aria-hidden="true" /></>}</>,
    };
  }
  return { ...nada, faixa: <Moldura testid="assombrar-resposta">{topo(`A sombra vem ${ladoDaSombra(rumo)}`)}
    <div className="inf">
      <button type="button" className="u opc t" disabled={x.ocupada || !podem.includes("fugir")} onClick={() => setFugindo(dela.id)} data-testid="assombrar-fugir"><Footprints size={19} strokeWidth={1.7} aria-hidden="true" />Fugir<em>{custo}</em><small>anda para longe</small></button>
      <BotaoDeRolar className="u opc t" disabled={x.ocupada} mao={{ tokenId: dela.em, dados: [{ lados: 10, cor: "#9fb4c7" }] }} onRolar={(forca) => void conj.responderSusto(dela.id, "confrontar", { forca })} data-testid="assombrar-confrontar"><Swords size={19} strokeWidth={1.7} aria-hidden="true" />Confrontar<small className="cu">{custo}</small>{n !== null && <em>{n > 10 ? "–" : n === 10 ? "10" : `${n}+`}</em>}<small>Vontade</small></BotaoDeRolar>
      <button type="button" className="u opc t" disabled={x.ocupada} onClick={() => void conj.responderSusto(dela.id, "ignorar")} data-testid="assombrar-ignorar"><EyeOff size={19} strokeWidth={1.7} aria-hidden="true" />Ignorar<em>{dadoDoSusto}</em><small>no fim do turno</small></button>
    </div></Moldura> };
}
