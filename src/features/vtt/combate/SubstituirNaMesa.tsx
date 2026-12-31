"use client";

/** Usurpação, Substituir: as ações da máquina num cartão, o alvo ou o ponto no mapa e a linha com o Desfazer. A mesa do narrador conduz a máquina. */

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Crosshair, Footprints, Undo2 } from "lucide-react";
import type { PontoAxial } from "../dominio/escalaMapa";
import { conduzirSubstituicaoAction } from "../acoes/trocaActions";
import { metrosEntre } from "./area";
import type { CaminhoPlanejado } from "./caminho";
import { Linha } from "./Cartao";
import { Moldura } from "./CartaoDeAcao";
import { MiraDoMovimento } from "./Deslocamento";
import { Espera, Vao } from "./FaixaDaTroca";
import { IconeDaMagia, IconeDaOpcao } from "./icones";
import { USURPACAO } from "./magias";
import type { EstadoTrilha, FormaDeMover } from "./modelo";
import { faseDaProva, lerProvas } from "./prova";
import type { AcaoDaMaquina } from "./substituir";
import { type ReacaoNaAcao, type Troca, teveDano } from "./troca";
import type { ProvaNaTela } from "./useProva";
import type { TrocaNaTela } from "./useTroca";
import { useLugarDaFaixa } from "./useLugarDaFaixa";

type Escolha = { grupoId: string; id: string; maquina: string; nome: string; pa: number; acoes: readonly AcaoDaMaquina[]; acao: AcaoDaMaquina | null };

function Faixa({ testid, className = "fa", children }: { testid: string; className?: string; children: ReactNode }) {
  const lugar = useLugarDaFaixa();
  return <div {...lugar} className={className} role="dialog" aria-label="Usurpação" data-testid={testid}><div className="jb"><div className="ji">{children}</div></div></div>;
}
const icone = (a: AcaoDaMaquina) => (a.tipo === "arma" ? <IconeDaOpcao o={{ icone: a.arma?.nome ? { arma: a.arma.icone ?? a.arma.nome } : { desarmado: true } }} tam={18} tamArma={22} traco={1.7} />
  : a.tipo === "mirar" ? <Crosshair size={18} strokeWidth={1.7} aria-hidden="true" /> : <Footprints size={18} strokeWidth={1.7} aria-hidden="true" />);

export function useSubstituir(x: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; narrador: boolean; tela: TrocaNaTela; prova: ProvaNaTela; /** Nada mais ocupa a faixa. */ livre: boolean;
  podeDesfazer: (r: ReacaoNaAcao) => boolean; centroDe: (id: string) => PontoAxial | null; paraPonto: (x: number, y: number) => PontoAxial | null; naTela: (p: PontoAxial) => { x: number; y: number } | null; noPalco: (p: PontoAxial) => { x: number; y: number } | null;
  folgaDe: (id: string) => number; tokenEm: (x: number, y: number) => string | null; planejar: (id: string, destino: PontoAxial) => CaminhoPlanejado | null; mover: (id: string, c: CaminhoPlanejado, forma: FormaDeMover) => void;
  pousar: (id: string, destino: PontoAxial) => void; tirarEfeito: (id: string) => void; onErro: (e: string) => void;
}): { abrir: (t: Troca, r: ReacaoNaAcao) => void; /** Está pedindo um clique no mapa. */ mirando: boolean; faixa: ReactNode; /** O ataque que saiu da faixa, com a volta. */ feita: ReactNode; /** A mesma linha, na faixa do ataque que entrou no lugar. */ naNova: (grupoId: string) => ReactNode; mira: ReactNode; cartao: ReactNode; desenho: ReactNode } {
  const { tela, prova, trilha, campaignId, sceneId } = x, { registro } = tela.mesa;
  const [escolha, setEscolha] = useState<Escolha | null>(null), [ponteiro, setPonteiro] = useState<{ ponto: PontoAxial | null; alvo: string | null } | null>(null);
  const aberta = escolha && tela.troca?.grupoId === escolha.grupoId && tela.troca.fase === "defesa" ? escolha : null;
  useEffect(() => { if (escolha && !aberta) setEscolha(null); }, [escolha, aberta]);
  useEffect(() => setPonteiro(null), [aberta?.acao]);

  // ── A mesa do narrador conduz a máquina, e a traz de volta ────────
  const agora = useRef(x), feitas = useRef(new Set<string>());
  agora.current = x;
  useEffect(() => {
    if (!x.narrador || !sceneId) return;
    const umaVez = (chave: string, fazer: () => unknown) => {
      if (feitas.current.has(chave)) return;
      feitas.current.add(chave);
      void conduzirSubstituicaoAction({ campaignId, efeito: chave }).then(async (r) => { if (r.ok) await fazer(); }).catch(() => { feitas.current.delete(chave); });
    };
    for (const t of tela.substituidas) {
      const eu = t.atacante.tokenId, s = t.substituida, d = t.desfez;
      if (s && trilha.efeitos.some((e) => e.id === s.efeito)) umaVez(s.efeito, () => {
        const m = agora.current;
        if (s.tipo === "andar") { const c = m.planejar(eu, s.destino!); if (c && c.metros > 0) m.mover(eu, c, "andar"); return; }
        if (s.tipo === "mirar") return m.prova.tentar({ deTokenId: eu, acao: "mirar", paraTokenId: s.alvo! }, 0.5);
        return m.tela.atacar({ atacanteTokenId: eu, alvos: [{ tokenId: s.alvo!, disparos: 1 }], armaInstanceId: s.arma?.id ?? null, ...(s.arma?.modo ? { modo: s.arma.modo as "arremesso" } : {}), ajuste: 0, magista: false }, 0.5);
      });
      if (d) umaVez(`${d.efeito}:volta`, async () => {
        const m = agora.current, onde = m.centroDe(eu);
        if (d.tipo === "andar") { if (d.origem && onde && metrosEntre(onde, d.origem) > 0.3) m.pousar(eu, d.origem); return; }
        const novo = d.tipo === "arma" ? m.tela.noLugarDe(t) : null, mirou = d.tipo === "mirar" ? lerProvas(m.tela.mesa.registro, sceneId).filter((q) => q.de.tokenId === eu && q.acao === "mirar" && q.em > t.em && !q.desfeita && faseDaProva(q) !== "cancelada").at(-1) : null;
        if (novo) await m.tela.cancelar(novo);
        if (mirou) await (faseDaProva(mirou) === "fim" ? m.prova.desfazer(mirou) : m.prova.cancelar(mirou));
        // Cancelar devolve a ação de graça, que já não vale.
        if (novo || mirou) m.tirarEfeito(d.efeito);
      });
    }
  }, [x.narrador, sceneId, campaignId, tela.substituidas, trilha.efeitos, registro]);

  const abrir = (t: Troca, r: ReacaoNaAcao) => void tela.acoesDaMaquina(t, r.id).then((acoes) => {
    if (acoes) setEscolha({ grupoId: t.grupoId, id: r.id, maquina: t.atacante.tokenId, nome: t.atacante.nome, pa: t.pa, acoes, acao: null });
  });
  const largar = () => setEscolha((e) => e && { ...e, acao: null });

  // ── O que ficou no lugar do ataque ────────────────────────────────
  const feito = [...tela.substituidas].reverse().flatMap((t) => {
    const s = t.substituida, r = s && t.reacoes.find((q) => q.id === s.id && !q.desfeita), novo = s ? tela.noLugarDe(t) : null;
    return s && r && x.podeDesfazer(r) && trilha.participantes.some((q) => q.id === t.atacante.tokenId && q.aberto) && !(novo && teveDano(novo)) ? [{ t, s, r, novo }] : [];
  })[0] ?? null;
  const linha = feito && (
    <div className="inf p rna" data-testid="substituir-feito"><IconeDaMagia magia={USURPACAO} tam={18} traco={1.7} /><b>Usurpação de {feito.r.por.nome}</b><small>O ataque de {feito.t.atacante.nome} deu lugar a {feito.s.nome}</small><Vao />
      <button type="button" className="botao botao--neutro botao--m" disabled={tela.ocupada} onClick={() => void tela.desfazerSubstituir(feito.t)} data-testid="substituir-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button></div>
  );
  const feita = x.livre && linha ? <Faixa testid="substituir-faixa">{linha}</Faixa> : null, naNova = (grupoId: string) => (feito?.novo?.grupoId === grupoId ? linha : null);
  const nada = { naNova, abrir, mirando: false, faixa: null, feita, mira: null, cartao: null, desenho: null };
  if (!aberta || !tela.troca) return nada;

  const c = x.centroDe(aberta.maquina), ancora = c && x.naTela(c), { acao } = aberta, troca = tela.troca;
  if (!acao) return { ...nada, cartao: ancora && (
    <Moldura ancora={ancora} folga={x.folgaDe(aberta.maquina)} tipo="sub" titulo={aberta.nome} sub={`No lugar do ataque · até ${aberta.pa} PA`} onFechar={() => setEscolha(null)}>
      <div className="ls">{aberta.acoes.map((a) => <Linha key={a.chave} icone={icone(a)} nome={a.nome} sub={a.sub} pa={a.pa} onClick={() => setEscolha({ ...aberta, acao: a })} />)}</div>
      <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" className="botao botao--neutro botao--outline botao--m" onClick={() => setEscolha(null)} data-testid="substituir-voltar">Voltar</button></div>
    </Moldura>
  ) };

  const andar = acao.tipo === "andar", ate = acao.ate;
  const chegada = (q: PontoAxial | null) => { const plano = q && x.planejar(aberta.maquina, q); return plano && plano.metros > 0 && (ate === null || plano.custo <= ate) ? plano.pontos.at(-1)! : null; };
  const serve = (id: string | null) => { const d = id && c ? x.centroDe(id) : null; return !!id && !!d && id !== aberta.maquina && (ate === null || metrosEntre(c!, d) <= ate + 0.5) ? id : null; };
  const para = andar ? chegada(ponteiro?.ponto ?? null) : ponteiro?.alvo ? x.centroDe(ponteiro.alvo) : null, a = c && x.noPalco(c), b = para && x.noPalco(para), raio = x.folgaDe(andar ? aberta.maquina : ponteiro?.alvo ?? aberta.maquina);
  return {
    ...nada, mirando: true,
    faixa: <Faixa testid="substituir-mira" className="fa mi"><div className="inf"><Espera>{acao.nome}: {andar ? `clique para onde, até ${ate} m` : `clique no alvo${ate === null ? "" : `, até ${ate} m`}`}</Espera><Vao /><button type="button" className="botao botao--neutro botao--outline" onClick={largar} data-testid="substituir-cancelar">Voltar</button></div></Faixa>,
    mira: <MiraDoMovimento sobreAlvo={!!ponteiro?.alvo} onLargar={largar} onSair={() => setPonteiro(null)} onApontar={(q, r) => setPonteiro({ ponto: x.paraPonto(q, r), alvo: andar ? null : serve(x.tokenEm(q, r)) })} onConfirmar={(q, r) => {
      if (tela.ocupada || !c) return;
      const destino = andar ? chegada(x.paraPonto(q, r)) : null, alvo = andar ? null : serve(x.tokenEm(q, r));
      if (destino) void tela.substituir(troca, aberta.id, { chave: acao.chave, destino, origem: c }); else if (alvo) void tela.substituir(troca, aberta.id, { chave: acao.chave, alvo });
    }} />,
    desenho: a && b && <><svg className="cbt-caminho" aria-hidden="true"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#7cc4ff" strokeWidth="2" strokeDasharray="6 6" /></svg>
      <span className={`cbt-alvo ${andar ? "ver" : "al"}`} style={{ left: b.x - raio, top: b.y - raio, width: raio * 2, height: raio * 2 }} aria-hidden="true" /></>,
  };
}
