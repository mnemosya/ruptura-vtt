"use client";

/** No lugar da faixa da troca: as ações menores, contra a CD do narrador ou contra a resposta de alguém. */

import { type ReactNode, useEffect, useState } from "react";
import { Crosshair, SlidersHorizontal, Swords, Undo2 } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { Espera, Lado, Passo, Rosto, Vao, corDe, sinal } from "./FaixaDaTroca";
import { BotaoDeRolar } from "./mao";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { estiloVar } from "./pecas";
import { CDS, NA_CENA, PROVAS, RESPOSTAS, conseguiu, dadosDoEstrangular, faseDaProva, margemContra, margemDe, pedeCd, textoDaProva, type Muda, type ProvaLida, type Rival } from "./prova";
import { parcelasDasChaves } from "./noAtaque";
import { Chaves } from "./Teste";
import { type Lutador, nomeDaMargem, somar } from "./troca";
import { type Livre, useLugarDaFaixa } from "./useLugarDaFaixa";
import { type ProvaNaTela, temReacao } from "./useProva";

const TESTE = "#9fb4c7", DANO = "#ff5f74";
const mesma = (a: Muda, b: Muda) => a.tipo === b.tipo && a.quem === b.quem;

export function FaixaDaProva({ tela, p: lida, trilha, narrador, tokens, ocupada, livre, adversarios, sair, magicas, feitas }: {
  tela: ProvaNaTela; p: ProvaLida; trilha: EstadoTrilha; narrador: boolean; tokens: ReadonlyMap<string, TokenApresentacao>; ocupada: boolean; livre: Livre | null; /** Esquivou com folga: pode dar um passo. */ sair?: ReactNode; /** Hesitação e Pacote de quem olha. */ magicas?: ReactNode; /** Os já usados. */ feitas?: ReactNode;
  /** Manobrar: contra quem dá para abrir a guarda. */ adversarios: (p: ProvaLida) => readonly Lutador[];
}) {
  const lugar = useLugarDaFaixa(livre), fase = faseDaProva(lida), def = PROVAS[lida.acao];
  const [cd, setCd] = useState<number | null>(null), [muda, setMuda] = useState<Muda>(NA_CENA), [arma, setArma] = useState<string | null>(null);
  const [respondendo, setRespondendo] = useState(false), [reacao, setReacao] = useState(true), [ajuste, setAjuste] = useState(0), [ajustando, setAjustando] = useState(false), [ligadas, setLigadas] = useState<string[]>([]);
  useEffect(() => { setCd(null); setMuda(NA_CENA); setArma(null); }, [lida.id]);
  useEffect(() => { setRespondendo(false); setReacao(true); setAjuste(0); setAjustando(false); setLigadas([]); }, [lida.id, fase]);

  // Antes de liberar, a conta com a CD só existe na tela do narrador.
  const p: ProvaLida = fase === "cd" ? { ...lida, cd } : lida, { para } = p, meu = tela.meu(p.de);
  const margem = margemDe(p), ok = conseguiu(p), cor = margem === null ? null : nomeDaMargem(margem, false), esconde = p.acao === "esconder";
  const gasto = p.custo.pa ? `${p.custo.pa} PA` : "", { valor, texto } = textoDaProva(p);
  const faltam = p.rivais.filter((r) => !r.respondeu), opcoes = tela.opcoes(p);

  const recusar = <button type="button" className="u bt" disabled={ocupada} onClick={() => void tela.cancelar(p)} data-testid="prova-recusar">{narrador ? "Recusar" : "Cancelar"}</button>;
  const esperar = (frase: string, por?: string) => (
    <div className="inf p" style={{ justifyContent: por || meu ? "flex-start" : "center", paddingLeft: 24 }}><Espera>{frase}</Espera>{(por || meu) && <Vao />}
      {por && <button type="button" className="u bt" style={{ height: 34 }} onClick={() => setRespondendo(true)} data-testid="prova-responder">Responder por {por}</button>}
      {(narrador || meu) && !p.liberada && recusar}
    </div>
  );
  const resultado = p.desfeita ? <span className="dnn"><span><b>Ação desfeita</b></span></span> : (
    <span className="dnn" data-testid="prova-resultado">{valor && <b className="g">{valor}</b>}
      <span><b>{texto}</b>{(gasto || !!p.fim?.dano || (p.fim && muda2(p))) && <small><span>{gasto && <>Gasta <em>{gasto}</em></>}{!!p.fim?.dano && <>{gasto && " · "}Dano <em>{p.fim.dano}</em></>}{p.fim && muda2(p) && <>{gasto && " · "}{muda2(p)}</>}</span></small>}</span>
    </span>
  );
  /** Quem recebeu o bônus ou a desvantagem do teste. */
  function muda2(x: ProvaLida): string | null {
    if (!conseguiu(x) || x.muda.tipo === "cena") return null;
    const nome = x.muda.quem ? tokens.get(x.muda.quem)?.nome ?? x.para?.nome ?? "" : x.de.nome;
    if (x.acao === "manobrar") return x.muda.tipo === "mais" ? `+1 no próximo ataque contra ${nome}` : `${nome}: –1 na próxima ação`;
    return `${nome}: ${x.muda.tipo === "mais" ? "+1" : "–1"} no próximo teste`;
  }

  let baixo: ReactNode = null;
  if (fase === "resposta") {
    const meus = faltam.filter((r) => tela.meu(r.quem)), doPj = faltam.find((r) => !r.quem.pn);
    const respondem = narrador && !respondendo ? meus.filter((r) => r.quem.pn) : meus;
    if (tela.sozinho(p)) baixo = esperar(`${para!.nome} rola a defesa`);
    else if (!respondem.length) baixo = esperar(!faltam.some((r) => !r.quem.pn) ? "Aguardando o narrador" : `${doPj!.quem.nome} ${def.reacao ? "escolhe a defesa" : `testa ${RESPOSTAS[def.contra[0]].nome}`}`, narrador ? doPj?.quem.nome : undefined);
    else {
      const um = respondem.length === 1 ? respondem[0] : null, quem = um ? trilha.participantes.find((x) => x.id === um.quem.tokenId) : null, livres = quem ? reacoesRestantes(quem) : 1, usa = temReacao(p) && reacao && livres > 0;
      const deUm = um ? opcoes?.find((o) => o.tokenId === um.quem.tokenId) : null;
      const chaves = (opcoes ?? []).filter((o) => respondem.some((x) => x.quem.tokenId === o.tokenId)).flatMap((o) => o.opcoes.flatMap((x) => x.chaves)).filter((c, i, l) => l.findIndex((x) => x.id === c.id) === i), somam = somar(parcelasDasChaves(chaves, ligadas));
      baixo = (
        <>
          {chaves.length > 0 && <div className="inf p" style={{ justifyContent: "flex-start", paddingLeft: 14 }}><Chaves chaves={chaves} aj={{ chaves: ligadas }} onMudar={(a) => setLigadas(a.chaves)} /></div>}
          <div className="inf">
            {temReacao(p) && um && (
              <button type="button" className="u sw2" aria-pressed={usa} disabled={livres < 1} onClick={() => setReacao((v) => !v)}>
                <i /><span className="x">Reação<span className="rq">{Array.from({ length: quem?.reacoesTotal ?? 1 }, (_, i) => <i key={i} className={i < livres - (usa ? 1 : 0) ? "c" : i < livres ? "p" : ""} />)}</span></span>
              </button>
            )}
            {def.contra.map((r) => {
              const bonus = deUm?.opcoes.find((o) => o.resposta === r)?.bonus, n = bonus === undefined ? null : Math.max(1, p.total + 1 - bonus - somam - ajuste + (temReacao(p) && !usa ? 2 : 0)), nome = r === "vigor" || r === "mobilidade" ? (temReacao(p) ? `Resistir · ${RESPOSTAS[r].nome}` : RESPOSTAS[r].nome) : RESPOSTAS[r].nome;
              return (
                <BotaoDeRolar key={r} className="u opc t" disabled={ocupada} mao={{ tokenId: respondem[0].quem.tokenId, dados: respondem.map(() => ({ lados: 10, cor: TESTE })) }} data-testid={`prova-resposta-${r}`}
                  onRolar={(f) => void tela.responder(p, respondem.map((x) => ({ tokenId: x.quem.tokenId, resposta: r, reacao: usa, ajuste, ...(ligadas.length ? { chaves: ligadas } : {}) })), f)}>
                  {temReacao(p) ? nome : `Rolar ${nome}`}{n !== null && <><em>{n > 10 ? "" : n === 10 ? "10" : `${n}+`}</em><small>{n > 10 ? "Não alcança" : "no dado"}</small></>}
                </BotaoDeRolar>
              );
            })}
            {um && <button type="button" className="u opc n" disabled={ocupada} onClick={() => void tela.responder(p, [{ tokenId: um.quem.tokenId, resposta: def.contra[0], reacao: false, ajuste: 0, semResposta: true }], 0)}>{def.reacao ? "Não defender" : "Não resistir"}</button>}
            {!um && <Vao />}
            <button type="button" className="u ajb" aria-label="Ajustar rolagem" aria-expanded={ajustando} onClick={() => setAjustando((v) => !v)}><SlidersHorizontal size={20} strokeWidth={1.8} /></button>
          </div>
          {ajustando && <div className="inf p" style={{ justifyContent: "flex-end" }}><span className="rot2">Modificador</span><Passo valor={ajuste ? sinal(ajuste) : "0"} rotulo="modificador" onMudar={(d) => setAjuste((v) => Math.max(-20, Math.min(20, v + d)))} /></div>}
        </>
      );
    }
  } else if ((fase === "cd" || fase === "liberar") && narrador) {
    const armas = p.acao === "desarmar" && ok ? opcoes?.[0]?.armas ?? [] : [];
    const mais = (quem: string | null, n: string): readonly [Muda, string] => [{ tipo: "mais", quem }, `+1 para ${n}`], menos = (quem: string, n: string): readonly [Muda, string] => [{ tipo: "menos", quem }, `–1 para ${n}`];
    const lista: (readonly [Muda, string])[] = !ok ? [] : p.acao === "pericia" ? [[NA_CENA, "Na cena"], para && !para.pn === !p.de.pn ? mais(para.tokenId, para.nome) : mais(null, p.de.nome), ...(para && para.pn !== p.de.pn ? [menos(para.tokenId, para.nome)] : [])]
      : p.acao === "manobrar" ? adversarios(p).slice(0, 2).flatMap((a): (readonly [Muda, string])[] => [[{ tipo: "mais", quem: a.tokenId }, `+1 contra ${a.nome}`], menos(a.tokenId, a.nome)]) : [];
    const mudas = p.acao === "manobrar" && lista.length ? [[NA_CENA, "Nada"] as const, ...lista] : lista;
    baixo = (
      <>
        {pedeCd(p) && (
          <div className="inf cds" data-testid="prova-cds"><span className="rot2">CD</span>
            {CDS.map(([nome, l]) => <span key={nome} className="cdg"><small>{nome}</small><span>{l.map((n) => <button key={n} type="button" className="u" aria-pressed={cd === n} onClick={() => setCd(n)} data-testid={`prova-cd-${n}`}>{n}</button>)}</span></span>)}
          </div>
        )}
        {mudas.length > 0 && (
          <div className="inf p efl"><span className="rot2">O que muda</span><div className="seg" role="group" aria-label="O que muda">
            {mudas.map(([m, nome]) => <button key={nome} type="button" className="u" aria-pressed={mesma(muda, m)} onClick={() => setMuda(m)}>{nome}</button>)}
          </div></div>
        )}
        {armas.length > 1 && (
          <div className="inf p efl"><span className="rot2">Arma</span><div className="seg" role="group" aria-label="Arma">
            {armas.map((a, i) => <button key={a.id} type="button" className="u" aria-pressed={(arma ?? armas[0].id) === a.id} onClick={() => setArma(a.id)} data-testid={`prova-arma-${i}`}>{a.nome}</button>)}
          </div></div>
        )}
        {(!pedeCd(p) || cd !== null) && (
          <div className="inf">{resultado}<Vao />{recusar}<button type="button" className="u prim" disabled={ocupada} onClick={() => void tela.liberar(p, { cd, muda: ok ? muda : NA_CENA, itemId: arma })} data-testid="prova-liberar">Liberar</button></div>
        )}
      </>
    );
  } else if (fase === "cd" || fase === "liberar") baixo = esperar("Aguardando o narrador");
  else if (fase === "dano") {
    const n = dadosDoEstrangular(margem ?? 0);
    baixo = meu || (narrador && respondendo) ? (
      <div className="inf p" style={{ justifyContent: "flex-end" }}><span className="rot2">Dano <b style={{ font: "inherit", color: "#eaf6ff" }}>{n}d4</b></span>
        <BotaoDeRolar className="u prim" style={{ height: 38 }} disabled={ocupada} mao={{ tokenId: p.de.tokenId, dados: Array.from({ length: n }, () => ({ lados: 4, cor: DANO })) }} onRolar={(f) => void tela.rolarDano(p, f)} data-testid="prova-dano">Rolar o dano</BotaoDeRolar></div>
    ) : esperar(`${p.de.nome} rola o dano`, narrador ? p.de.nome : undefined);
  } else baixo = (
    <div className="inf">{resultado}<Vao />
      {fase === "fim" && narrador && !p.desfeita && <button type="button" className="u bt" disabled={ocupada} onClick={() => void tela.desfazer(p)} data-testid="prova-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button>}
    </div>
  );

  const linha = (r: Rival) => {
    const viu = r.respondeu && margemContra(p, r) < 0;
    return (
      <div key={r.quem.tokenId} className="mrw" style={corDe(r.quem)}>
        <Rosto l={r.quem} tokens={tokens} /><b>{r.quem.nome}</b><small>Percepção</small><Vao />
        {r.respondeu && <><span className={viu ? "vv lg2" : "vv ok lg2"}>{viu ? "Percebeu" : "Perdeu de vista"}</span><span className="t2">{r.total ?? "–"}</span></>}
      </div>
    );
  };
  const rival = p.rivais[0];
  return (
    <div {...lugar} className="fa" role="status" data-testid="combate-prova" data-fase={fase} data-acao={p.acao}>
      <div className="jb"><div className="ji">
        <div className={esconde && p.rivais.length ? "duo vs" : "duo"}>
          <Lado l={p.de} sub={p.nome} tokens={tokens} dado={p.dado} parcelas={p.parcelas} total={String(p.total)} forte={margem === null || ok} />
          {esconde && p.rivais.length ? <div className="mts">{p.rivais.map(linha)}</div> : (
            <>
              <div className="cen" style={estiloVar({ "--ac": cor?.cor ?? "#54758a" })}>
                {margem !== null && cor ? <><b>{sinal(margem)}</b><span>{cor.nome}</span></> : <Swords size={26} strokeWidth={1.6} aria-hidden="true" />}
              </div>
              {rival ? (
                <Lado direita l={rival.quem} tokens={tokens} dado={rival.dado} parcelas={rival.parcelas} forte={margem !== null && !ok} total={rival.respondeu ? String(rival.total ?? "–") : ""}
                  sub={!rival.respondeu ? "Ainda sem defesa" : rival.resposta && rival.total !== null ? (temReacao(p) && rival.resposta !== "esquivar" ? `Resistir · ${RESPOSTAS[rival.resposta].nome}` : RESPOSTAS[rival.resposta].nome) : "Sem defesa"} />
              ) : (
                <div className="fl d"><span className={margem !== null && !ok ? "tt v" : "tt"}>{p.cd ?? ""}</span>
                  <span><b>{esconde ? "Ninguém por perto" : "Dificuldade"}</b>{!esconde && <small>Definida pelo narrador</small>}{p.cd !== null && <span className="co"><span>CD</span></span>}</span>
                  <span className="hx"><svg className="hxs" viewBox="0 0 48 48" aria-hidden="true"><polygon points="24,2 43,13 43,35 24,46 5,35 5,13" /></svg>{p.acao === "mirar" ? <Crosshair size={20} strokeWidth={1.7} /> : <SlidersHorizontal size={20} strokeWidth={1.7} />}</span></div>
              )}
            </>
          )}
        </div>
        {feitas}
        {magicas}
        {sair}{!sair && baixo}
      </div></div>
    </div>
  );
}
