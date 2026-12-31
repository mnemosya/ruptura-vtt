"use client";

/** No lugar da faixa da troca: as ações menores, contra a CD do narrador ou contra a resposta de alguém. */

import { type ReactNode, useEffect, useState } from "react";
import { Crosshair, SlidersHorizontal, Swords, Undo2 } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { BotaoDoDadoDeSobrecarga } from "./BotaoDeSurto";
import { maoDoTeste } from "./dadoDeSobrecarga";
import { useRecursosDoToken } from "./CartaoDeRecursos";
import { CampoDaCd, Espera, Lado, Passo, Rosto, Vao, corDe, sinal } from "./FaixaDaTroca";
import { BotaoDeRolar } from "./mao";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { estiloVar } from "./pecas";
import { entregarDocumentoDoPontoAction } from "../acoes/pontoActions";
import { useDocumentoDoPonto, useNomeDoPonto } from "../shell/pontos/documentos";
import { CDS, NA_CENA, NOME_NO_PONTO, PROVAS, RESPOSTAS, comODado, conseguiu, contraVarios, dadosDaProva, faseDaProva, margemContra, margemDe, pedeCd, quemEscolheODado, semResposta, textoDaProva, type Muda, type ProvaLida, type Rival } from "./prova";
import { parcelasDasChaves } from "./noAtaque";
import { Chaves } from "./Teste";
import { CD_SEM_DEFESA, type Lutador, nomeDaMargem, somar } from "./troca";
import { type Livre, useLugarDaFaixa } from "./useLugarDaFaixa";
import { type ProvaNaTela, temReacao } from "./useProva";

const TESTE = "#9fb4c7", DANO = "#ff5f74";
const mesma = (a: Muda, b: Muda) => a.tipo === b.tipo && a.quem === b.quem;

export function FaixaDaProva({ tela, p: lida, trilha, narrador, tokens, ocupada, livre, adversarios, sair, magicas, feitas, onErro }: {
  onErro: (e: string) => void; tela: ProvaNaTela; p: ProvaLida; trilha: EstadoTrilha; narrador: boolean; tokens: ReadonlyMap<string, TokenApresentacao>; ocupada: boolean; livre: Livre | null; /** Esquivou com folga: pode dar um passo. */ sair?: ReactNode; /** Hesitação e Pacote de quem olha. */ magicas?: ReactNode; /** Os já usados. */ feitas?: ReactNode;
  /** Manobrar: contra quem dá para abrir a guarda. */ adversarios: (p: ProvaLida) => readonly Lutador[];
}) {
  const lugar = useLugarDaFaixa(livre), fase = faseDaProva(lida), def = PROVAS[lida.acao];
  const [cd, setCd] = useState<number | null>(null), [muda, setMuda] = useState<Muda>(NA_CENA), [arma, setArma] = useState<string | null>(null);
  const [respondendo, setRespondendo] = useState(false), [reacao, setReacao] = useState(true), [ajuste, setAjuste] = useState(0), [ajustando, setAjustando] = useState(false), [ligadas, setLigadas] = useState<string[]>([]);
  useEffect(() => { setCd(null); setMuda(NA_CENA); setArma(null); setEntrega(null); }, [lida.id]);
  // Documento que o ponto investigado guarda: o narrador escolhe a quem vai, junto com o Liberar.
  const documento = useDocumentoDoPonto(narrador ? lida.ponto?.id : undefined);
  const nomeDoPonto = useNomeDoPonto(narrador ? lida.ponto?.id : undefined);
  const [entrega, setEntrega] = useState<"nao" | "quem" | "grupo" | null>(null);
  useEffect(() => { setRespondendo(false); setReacao(true); setAjuste(0); setAjustando(false); setLigadas([]); }, [lida.id, fase]);

  // Antes de liberar, a conta com a CD só existe na tela do narrador.
  const p: ProvaLida = fase === "cd" ? { ...lida, cd } : fase === "liberar" && semResposta(lida) ? { ...lida, cd: cd ?? lida.cd } : lida, { para } = p, meu = tela.meu(p.de);
  /** Ninguém respondeu: a CD aparece para todos depois de liberar. */
  const naCd = semResposta(p) && (narrador || p.liberada), cdAtual = p.cd ?? CD_SEM_DEFESA;
  const margem = semResposta(p) && !naCd ? null : margemDe(p), ok = conseguiu(p), cor = margem === null ? null : nomeDaMargem(margem, false), esconde = contraVarios(p.acao);
  /** Trocar o dado de quem escolhe vira a falha em sucesso: o que depende dele se decide desde já. */
  const escolhe = quemEscolheODado(p), da = ok || (!!escolhe && conseguiu(comODado(p, escolhe.tokenId)));
  const ficha = useRecursosDoToken(tela.campaignId, fase === "sobrecarga" && tela.meu(escolhe!) ? escolhe!.tokenId : null, 0, onErro).dados?.character;
  const gasto = p.custo.pa ? `${p.custo.pa} PA` : "", { valor, texto } = textoDaProva(p);
  const faltam = p.rivais.filter((r) => !r.respondeu), opcoes = tela.opcoes(p);

  const recusar = <button type="button" className="botao botao--neutro botao--outline" disabled={ocupada} onClick={() => void tela.cancelar(p)} data-testid="prova-recusar">{narrador ? "Recusar" : "Cancelar"}</button>;
  const esperar = (frase: string, por?: string) => (
    <div className="inf p" style={{ justifyContent: por || meu ? "flex-start" : "center", paddingLeft: 24 }}><Espera>{frase}</Espera>{(por || meu) && <Vao />}
      {por && <button type="button" className="botao botao--neutro botao--m" onClick={() => setRespondendo(true)} data-testid="prova-responder">Responder por {por}</button>}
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
                <i /><span className="x">Reação<span className="rq">{Array.from({ length: quem?.reacoesTotal ?? 1 }, (_, i) => <i key={i} className={i < livres ? "c" : ""} />)}</span></span>
              </button>
            )}
            {def.contra.map((r) => {
              const bonus = deUm?.opcoes.find((o) => o.resposta === r)?.bonus, soma = bonus === undefined ? null : bonus + somam + ajuste - (temReacao(p) && !usa ? 2 : 0), nome = r === "vigor" || r === "mobilidade" ? (temReacao(p) ? `Resistir · ${RESPOSTAS[r].nome}` : RESPOSTAS[r].nome) : RESPOSTAS[r].nome;
              return (
                <BotaoDeRolar key={r} className="botao dfs" disabled={ocupada} mao={{ tokenId: respondem[0].quem.tokenId, dados: respondem.flatMap((x) => maoDoTeste(TESTE, opcoes?.find((o) => o.tokenId === x.quem.tokenId)?.magista)) }} data-testid={`prova-resposta-${r}`}
                  onRolar={(f) => void tela.responder(p, respondem.map((x) => ({ tokenId: x.quem.tokenId, resposta: r, reacao: usa, ajuste, ...(ligadas.length ? { chaves: ligadas } : {}) })), f)}>
                  {temReacao(p) ? nome : `Rolar ${nome}`}{soma !== null && <em>{sinal(soma)}</em>}
                </BotaoDeRolar>
              );
            })}
            {um && <button type="button" className="botao botao--neutro botao--outline dfs" disabled={ocupada} onClick={() => void tela.responder(p, [{ tokenId: um.quem.tokenId, resposta: def.contra[0], reacao: false, ajuste: 0, semResposta: true }], 0)}>{def.reacao ? "Não defender" : "Não resistir"}</button>}
            {!um && <Vao />}
            <button type="button" className="botao botao--neutro botao--icone ajb" aria-label="Ajustar rolagem" aria-expanded={ajustando} onClick={() => setAjustando((v) => !v)}><SlidersHorizontal size={20} strokeWidth={1.8} /></button>
          </div>
          {ajustando && <div className="inf p" style={{ justifyContent: "flex-end" }}><span className="rot2">Modificador</span><Passo valor={ajuste ? sinal(ajuste) : "0"} rotulo="modificador" onMudar={(d) => setAjuste((v) => Math.max(-20, Math.min(20, v + d)))} /></div>}
        </>
      );
    }
  } else if ((fase === "cd" || fase === "liberar") && narrador) {
    const armas = p.acao === "desarmar" && da ? opcoes?.[0]?.armas ?? [] : [];
    // Conseguiu: vai para quem investigou. Não conseguiu: fica com o narrador.
    const vaiPara = (conseguiu: boolean) => (conseguiu && p.ponto?.faz === "investigar" ? (p.de.characterId ? "quem" : "grupo") : "nao"), vai = entrega ?? vaiPara(ok);
    const mais = (quem: string | null, n: string): readonly [Muda, string] => [{ tipo: "mais", quem }, `+1 para ${n}`], menos = (quem: string, n: string): readonly [Muda, string] => [{ tipo: "menos", quem }, `–1 para ${n}`];
    const lista: (readonly [Muda, string])[] = !da || p.ponto ? [] : p.acao === "pericia" ? [[NA_CENA, "Na cena"], para && !para.pn === !p.de.pn ? mais(para.tokenId, para.nome) : mais(null, p.de.nome), ...(para && para.pn !== p.de.pn ? [menos(para.tokenId, para.nome)] : [])]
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
        {documento && p.ponto && (!pedeCd(p) || cd !== null) && (
          <div className="inf p efl"><span className="rot2">{documento.titulo}</span><div className="seg" role="group" aria-label="Entregar o documento" data-testid="prova-entrega">
            <button type="button" className="u" aria-pressed={vai === "nao"} onClick={() => setEntrega("nao")}>Não entregar</button>
            {p.de.characterId && <button type="button" className="u" aria-pressed={vai === "quem"} onClick={() => setEntrega("quem")} data-testid="prova-entrega-quem">Para {p.de.nome}</button>}
            <button type="button" className="u" aria-pressed={vai === "grupo"} onClick={() => setEntrega("grupo")} data-testid="prova-entrega-grupo">Para o grupo</button>
          </div></div>
        )}
        {(!pedeCd(p) || cd !== null) && (
          <div className="inf">{p.ponto ? null : resultado}<Vao />{recusar}<button type="button" className="botao botao--solid" disabled={ocupada} data-testid="prova-liberar" onClick={() => {
            void tela.liberar(p, { cd, muda: da ? muda : NA_CENA, itemId: arma });
            const pontoId = p.ponto?.id, entregar = (a: typeof vai) => { if (documento && pontoId && a !== "nao") void entregarDocumentoDoPontoAction({ campaignId: tela.campaignId, pontoId, characterId: a === "quem" ? p.de.characterId : null }).catch(() => null); };
            // Sem escolha do narrador, o documento segue o resultado: com o dado ainda em aberto, espera por ele.
            if (escolhe) tela.noFim(p.id, (x) => entregar(entrega ?? vaiPara(conseguiu(x)))); else entregar(vai);
          }}>Liberar</button></div>
        )}
      </>
    );
  } else if (fase === "cd" || fase === "liberar") baixo = esperar("Aguardando o narrador");
  else if (fase === "sobrecarga") {
    const x = escolhe!, daqui = x.tokenId === p.de.tokenId ? p : p.rivais.find((r) => r.quem.tokenId === x.tokenId)!, total = daqui.total!;
    baixo = tela.meu(x) && (!narrador || x.pn || respondendo) ? (
      <div className="inf">
        <button type="button" className="u opc" disabled={ocupada} onClick={() => void tela.escolherDado(p, x.tokenId, false)} data-testid="prova-ficar">Ficar com {total}</button>
        <BotaoDoDadoDeSobrecarga de={total} para={total - daqui.dado! + daqui.sobrecarga!.dado} ficha={ficha} ocupada={ocupada} onUsar={() => void tela.escolherDado(p, x.tokenId, true)} testid="prova-sobrecarga" />
      </div>
    ) : esperar(`${x.nome} escolhe o dado`, narrador ? x.nome : undefined);
  } else if (fase === "dano") {
    const { n, lados } = dadosDaProva(p), repara = p.acao === "reparar";
    baixo = meu || (narrador && respondendo) ? (
      <div className="inf p" style={{ justifyContent: "flex-end" }}><span className="rot2">{repara ? "Reparo" : "Dano"} <b style={{ font: "inherit", color: "#eaf6ff" }}>{n}d{lados}</b></span>
        <BotaoDeRolar className="botao botao--solid" disabled={ocupada} mao={{ tokenId: p.de.tokenId, dados: Array.from({ length: n }, () => ({ lados, cor: repara ? TESTE : DANO })) }} onRolar={(f) => void tela.rolarDano(p, f)} data-testid="prova-dano">{repara ? "Rolar o reparo" : "Rolar o dano"}</BotaoDeRolar></div>
    ) : esperar(`${p.de.nome} rola o ${repara ? "reparo" : "dano"}`, narrador ? p.de.nome : undefined);
  // No ponto, o número e a margem de cima já dizem tudo: embaixo fica só o Desfazer do narrador.
  } else if (p.ponto && !p.desfeita && !(fase === "fim" && narrador)) baixo = null;
  else baixo = (
    <div className="inf">{p.ponto && !p.desfeita ? null : resultado}<Vao />
      {fase === "fim" && narrador && !p.desfeita && <button type="button" className="botao botao--neutro" disabled={ocupada} onClick={() => void tela.desfazer(p)} data-testid="prova-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button>}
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
          <Lado l={p.de} sub={p.ponto ? `${NOME_NO_PONTO[p.ponto.faz]} · ${nomeDoPonto ?? p.ponto.nome}` : p.nome} tokens={tokens} dado={p.dado} sobrecarga={p.sobrecarga?.estado === "usada"} parcelas={p.parcelas} total={String(p.total)} forte={margem === null || ok} />
          {esconde && p.rivais.length ? <div className="mts">{p.rivais.map(linha)}</div> : (
            <>
              <div className="cen" style={estiloVar({ "--ac": cor?.cor ?? "#54758a" })}>
                {margem !== null && cor ? <><b>{sinal(margem)}</b><span>{cor.nome}</span></> : <Swords size={26} strokeWidth={1.6} aria-hidden="true" />}
              </div>
              {rival ? (
                <Lado direita l={rival.quem} tokens={tokens} dado={rival.dado} sobrecarga={rival.sobrecarga?.estado === "usada"} parcelas={rival.parcelas} forte={margem !== null && !ok} total={naCd ? String(cdAtual) : rival.respondeu ? String(rival.total ?? "–") : ""}
                  nota={!naCd ? undefined : fase === "liberar" ? <CampoDaCd valor={cdAtual} parado={ocupada} onMudar={setCd} onDigitando={() => {}} /> : <span>CD <b>{cdAtual}</b></span>}
                  sub={!rival.respondeu ? "Ainda sem defesa" : rival.resposta && rival.total !== null ? (temReacao(p) && rival.resposta !== "esquivar" ? `Resistir · ${RESPOSTAS[rival.resposta].nome}` : RESPOSTAS[rival.resposta].nome) : "Sem defesa"} />
              ) : (
                <div className="fl d"><span className={margem !== null && !ok ? "tt v" : "tt"}>{p.cd ?? ""}</span>
                  <span><b>{esconde ? "Ninguém por perto" : "Dificuldade"}</b>{!esconde && <small>{p.acao === "reparar" ? "Do Kit de Reparo" : "Definida pelo narrador"}</small>}{p.cd !== null && <span className="co"><span>CD</span></span>}</span>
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
