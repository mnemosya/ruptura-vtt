"use client";

/** No lugar da faixa da troca: a mira de uma magia e o que acontece depois de conjurada. */

import { FecharFaixa } from "./AbasDasFaixas";
import { type ReactNode, useEffect, useState } from "react";
import { Shield, SlidersHorizontal, Swords, Undo2, Wind } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { VERTENTE_DO_ARSENAL, dadosDoUso } from "./arsenalNoMapa";
import { type ConjuracaoLida, alcanceDoEmpurrao, alvoDoTeste, dadosDepois, faseDe, fraseDe, funcionou, oQueContar, quemEscolhe } from "./conjuracao";
import { maoDoTeste } from "./dadoDeSobrecarga";
import { BotaoDeSurto, PrecoDaSobrecarga } from "./BotaoDeSurto";
import { useRecursosDoToken } from "./CartaoDeRecursos";
import { EscolhasDaMira, type MagiaDeQuem } from "./EscolhasDaMagia";
import { Espera, Lado, Passo, Vao, sinal } from "./FaixaDaTroca";
import { ehFora } from "./fora";
import { IconeDaMagia } from "./icones";
import { dadosDaConjuracao, magiaDoCombate, noNivel, pagaReacao, testaTecnomagia } from "./magias";
import { BotaoDeRolar } from "./mao";
import type { Preparo } from "./mira";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { Custo, estiloVar } from "./pecas";
import type { Lutador } from "./troca";
import type { Character } from "@/lib/character";
import { maoDosSurtos, surtosDoPreparo } from "./SurtosDaMagia";
import { impactoNaMagia, nomesDosSurtos } from "./surtos";
import type { ConjuracaoNaTela } from "./useConjuracao";
import { type Livre, useLugarDaFaixa } from "./useLugarDaFaixa";

type Tokens = ReadonlyMap<string, TokenApresentacao>;
const DADO = "#5cc8ff", TESTE = "#9fb4c7", DANO = "#ff5f74";

/** Os dados que o botão de conjurar põe na mão. */
export function maoDaMagia(tokenId: string, m: MagiaDeQuem, x: Preparo, hostil = false, ficha?: Character | null, livre = false, magista = false) {
  const daMagia = dadosDaConjuracao(m, x.escolha, x.noObjeto), surtos = surtosDoPreparo(m, x, livre), impacto = surtos.impacto && daMagia.length ? impactoNaMagia(m, x.escolha, x.noObjeto, ficha) : null;
  const doTeste = testaTecnomagia(m, x.protegido, hostil) ? [10] : dadosDoUso(m), lados = [...daMagia, ...Array.from({ length: impacto?.dados ?? 0 }, () => impacto!.lados), ...doTeste];
  const dados = [...lados.map((l) => ({ lados: l, cor: DADO })), ...(magista && doTeste.length ? maoDoTeste(DADO, true).slice(1) : []), ...maoDosSurtos(ficha, surtos)];
  return dados.length ? { tokenId, dados } : undefined;
}

/** Enquanto se aponta: o que falta fazer e o que muda a mira. O resto se escolhe no cartão, depois do clique. */
export function FaixaDeMira({ m, x, aviso, alternativa, onMudar, onGirar, onCancelar }: {
  m: MagiaDeQuem; x: Preparo; aviso: string; /** Outro jeito de usar: num objeto, ou sem alvo. */ alternativa?: { nome: string; onClick: () => void };
  onMudar: (x: Preparo) => void; onGirar: (graus: number) => void; onCancelar: () => void;
}) {
  const lugar = useLugarDaFaixa();
  return (
    <div {...lugar} className="fa mi" role="dialog" aria-label={m.nome} data-testid="combate-preparo">
      <div className="jb"><div className="ji">
        <div className="inf">
          <Espera>{m.nome}: {aviso}</Espera><Vao />
          <EscolhasDaMira m={m} x={x} onMudar={onMudar} onGirar={onGirar} />
          {alternativa && <button type="button" className="botao botao--neutro" onClick={alternativa.onClick} data-testid="magia-alternativa">{alternativa.nome}</button>}
          <button type="button" className="botao botao--neutro botao--outline" onClick={onCancelar} data-testid="magia-cancelar">Cancelar</button>
        </div>
      </div></div>
    </div>
  );
}

const plural = (c: ConjuracaoLida["custo"]) => [c.reacao ? "1 Reação" : c.pa ? `${c.pa} PA` : "", c.mana + c.temporaria ? `${c.mana + c.temporaria} Mana` : ""].filter(Boolean).join(" e ");

export function FaixaDaConjuracao({ tela, c, trilha, narrador, tokens, campaignId, ocupada, magicas, livre, onFechar, onComecar, onErro }: {
  tela: ConjuracaoNaTela; /** Narrador, sem combate: começa um com quem está nesta magia. */ onComecar?: () => void; /** O X: tira da frente, sem decidir nada. */ onFechar?: () => void; c: ConjuracaoLida; trilha: EstadoTrilha; narrador: boolean; tokens: Tokens; ocupada: boolean; /** Contravetor e Sobressalto de quem olha. */ magicas?: ReactNode; livre: Livre | null; campaignId: string; onErro: (e: string) => void;
}) {
  const lugar = useLugarDaFaixa(livre), fora = ehFora(trilha), m = magiaDoCombate(c.magia)!, fase = faseDe(c), { para, resposta: r } = c;
  const [respondendo, setRespondendo] = useState(false), [reacao, setReacao] = useState(true), [ajuste, setAjuste] = useState(0), [ajustando, setAjustando] = useState(false);
  useEffect(() => { setRespondendo(false); setReacao(true); setAjuste(0); setAjustando(false); }, [c.id, fase]);
  const doArsenal = m.vertente === VERTENTE_DO_ARSENAL, testes = tela.testes(c) ?? [], meu = tela.meu(c.de), op = m.escolhas?.[c.escolha]?.nome;
  const quem = trilha.participantes.find((x) => x.id === para?.tokenId), livres = quem ? reacoesRestantes(quem) : 1;
  const nome = c.tipo === "pisar" ? op ?? m.nome : c.tipo === "repetir" ? `Repetir ${c.testada ?? "o teste"}` : [m.nome, c.esferas ?? op].filter(Boolean).join(" · ");
  const gasto = plural(c.custo), comSurtos = nomesDosSurtos((c.surtos ?? []).map((s) => s.tipo));
  const passaram = fase === "dano" || fase === "fim" ? tela.passaram(c) : [];
  const ficha = useRecursosDoToken(campaignId, passaram.length ? c.de.tokenId : null, 0, onErro).dados?.character;

  const recusar = <button type="button" className="botao botao--neutro botao--outline" disabled={ocupada} onClick={() => void tela.cancelar(c)} data-testid="magia-recusar">{narrador ? "Recusar" : "Cancelar"}</button>;
  const esperar = (texto: string, por?: string) => (
    <div className="inf p" style={{ justifyContent: por || meu ? "flex-start" : "center", paddingLeft: 24 }}><Espera>{texto}</Espera>{(por || meu) && <Vao />}
      {por && <button type="button" className="botao botao--neutro botao--m" onClick={() => setRespondendo(true)} data-testid="magia-responder">Responder por {por}</button>}
      {(((narrador || meu) && c.tipo === "conjurar") || (narrador && !!c.grupo)) && !c.liberada && recusar}
    </div>
  );
  const frase = (texto: string, mais?: string) => <span className="dnn"><span><b>{texto}</b>{(mais || gasto || comSurtos) && <small><span>{mais ?? <>{gasto && <>Gasta <em>{gasto}</em></>}{gasto && comSurtos && " · "}{comSurtos}</>}</span></small>}</span></span>;

  let baixo: ReactNode = null;
  if (fase === "teste") {
    baixo = narrador ? (
      <div className="inf"><span className="rot2">Resiste com</span>
        {(["Vigor", "Mobilidade"] as const).map((t) => { const b = testes.find((x) => x.testada === t)?.bonus; return <button key={t} type="button" className="u opc" disabled={ocupada} onClick={() => void tela.escolherTeste(c, t)} data-testid={`magia-teste-${t.toLowerCase()}`}>{t}{b !== undefined && <small>{sinal(b)}</small>}</button>; })}
        {(c.tipo === "conjurar" || !!c.grupo) && recusar}
      </div>
    ) : esperar("O narrador escolhe o teste");
  } else if (fase === "resposta" && para) {
    const defende = c.teste === "Esquivar", usa = defende && reacao && livres > 0;
    if (tela.sozinho(c)) baixo = esperar(`${para.nome} rola ${defende ? "a defesa" : c.testada}`);
    else if (tela.meu(para) || (narrador && respondendo)) {
      baixo = (
        <>
          <div className="inf">
            {defende && !fora && (
              <button type="button" className="u sw2" aria-pressed={usa} disabled={livres < 1} onClick={() => setReacao((v) => !v)}>
                <i /><span className="x">Reação<span className="rq">{Array.from({ length: quem?.reacoesTotal ?? 1 }, (_, i) => <i key={i} className={i < livres ? "c" : ""} />)}</span></span>
              </button>
            )}
            {testes.map((t) => {
              const soma = t.bonus + ajuste - (defende && !usa ? 2 : 0);
              return (
                <BotaoDeRolar key={t.testada} className="botao dfs" disabled={ocupada} mao={{ tokenId: para.tokenId, dados: maoDoTeste(TESTE, tela.magista(para.tokenId)) }} data-testid="magia-rolar-teste"
                  onRolar={(f) => void tela.responder(c, { testada: t.testada, reacao: usa, ajuste }, f)}>
                  {t.testada === "Esquivar" ? <Wind size={19} strokeWidth={1.7} /> : t.testada === "Bloquear" ? <Shield size={19} strokeWidth={1.7} /> : null}
                  {defende ? t.testada : `Rolar ${t.testada}`}<em>{sinal(soma)}</em>
                </BotaoDeRolar>
              );
            })}
            {!testes.length && <Vao />}
            <button type="button" className="botao botao--neutro botao--outline dfs" disabled={ocupada} onClick={() => void tela.responder(c, { testada: c.testada!, reacao: false, ajuste: 0, semDefesa: true }, 0)}>{defende ? "Não defender" : "Não resistir"}</button>
            <button type="button" className="botao botao--neutro botao--icone ajb" aria-label="Ajustar rolagem" aria-expanded={ajustando} onClick={() => setAjustando((v) => !v)}><SlidersHorizontal size={20} strokeWidth={1.8} /></button>
          </div>
          {ajustando && <div className="inf p" style={{ justifyContent: "flex-end" }}><span className="rot2">Modificador</span><Passo valor={ajuste ? sinal(ajuste) : "0"} rotulo="modificador" onMudar={(d) => setAjuste((v) => Math.max(-20, Math.min(20, v + d)))} /></div>}
        </>
      );
    } else baixo = esperar(para.pn && !narrador ? "Aguardando o narrador" : `${para.nome} testa ${c.testada}`, narrador ? para.nome : undefined);
  } else if (fase === "liberar") {
    if (c.teste !== "Tecnomagia") baixo = <div className="inf">{frase(fraseDe(c))}</div>;
    else if (!narrador) baixo = esperar("Aguardando o narrador");
    else baixo = (
      <div className="inf">{frase("O sensor aceita o sinal falso?")}<Vao />{recusar}
        <button type="button" className="botao botao--neutro" disabled={ocupada} onClick={() => void tela.liberar(c, { passou: false })}>Não passou</button>
        <button type="button" className="botao botao--solid" disabled={ocupada} onClick={() => void tela.liberar(c, { passou: true })} data-testid="magia-liberar">Passou</button>
      </div>
    );
  } else if (fase === "dano") {
    baixo = meu || (narrador && respondendo) ? (
      <div className="inf p" style={{ justifyContent: "flex-end" }}><span className="rot2">Dano <b style={{ font: "inherit", color: "#eaf6ff" }}>{doArsenal && m.golpe ? [m.golpe.dado, m.golpe.mais?.dado].filter(Boolean).join("+") : `${dadosDepois(c).length - (c.impacto === 2 ? 1 : 0)}d${dadosDepois(c)[0]}${c.depois?.soma === false ? "" : `+${c.vertente}`}`}</b></span>
        <BotaoDeRolar className="botao botao--solid" disabled={ocupada} mao={{ tokenId: c.de.tokenId, dados: dadosDepois(c).map((lados) => ({ lados, cor: DANO })) }} onRolar={(f) => void tela.rolarDado(c, f)} data-testid="magia-dano">Rolar o dano</BotaoDeRolar></div>
    ) : esperar(`${c.de.nome} rola o dano`, narrador ? c.de.nome : undefined);
  } else if (fase === "item") {
    const escolhe = quemEscolhe(c), solta = escolhe === c.de;
    baixo = tela.meu(escolhe) || (narrador && respondendo) ? (
      <div className="inf"><span className="rot2">{para!.nome} {solta ? "solta" : "encerra"}</span>
        {c.itens!.map((i) => <button key={i.id} type="button" className="u opc" disabled={ocupada} onClick={() => void tela.soltarItem(c, i.id)} data-testid="critico-item">{i.nome}</button>)}
      </div>
    ) : esperar(solta ? `${c.de.nome} escolhe o item` : `${escolhe.nome} escolhe o que encerra`, narrador ? escolhe.nome : undefined);
  } else if (fase === "destino") baixo = <div className="inf p"><Espera>{meu ? `Clique para onde levar, até ${alcanceDoEmpurrao(c)} m` : `${c.de.nome} escolhe para onde levar`}</Espera></div>;
  else if (fase === "freio") {
    const [so] = c.segura!.por, decide = c.segura!.por.length === 1 && tela.meu({ tokenId: so, characterId: null, nome: "", pn: false });
    baixo = <div className="inf">{frase(fraseDe(c))}<Vao />{(narrador || decide) && magicas && <button type="button" className="botao botao--neutro" disabled={ocupada} onClick={() => void tela.soltar(c)} data-testid="magia-soltar">Deixar seguir</button>}</div>;
  } else if (fase === "saida") baixo = magicas ? null : <div className="inf p"><Espera>{`${para!.nome} sai do lugar`}</Espera></div>;
  else if (fase === "fim" && tela.esperando(c)) baixo = esperar("O narrador escolhe o teste");
  else if (fase === "fim") {
    const dano = c.fim!.dano;
    baixo = (
      <div className="inf">
        {c.desfeita ? frase(c.golpe ? "Teste desfeito" : doArsenal ? `${m.nome}: desfeito` : "Magia desfeita", "") : dano && c.tipo !== "atingir" && !(m.golpe && !funcionou(c)) ? <span className="dnn"><b>{dano}</b><span><b>{fraseDe(c)}</b><small><span>de dano{gasto && <> · Gasta <em>{gasto}</em></>}</span></small></span></span> : frase((narrador && oQueContar(c)) || fraseDe(c))}
        <Vao />{narrador && !c.desfeita && <button type="button" className="botao botao--neutro" disabled={ocupada} onClick={() => void tela.desfazer(c)} data-testid="magia-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button>}
      </div>
    );
  } else baixo = <div className="inf">{frase(fraseDe(c))}</div>;
  if (passaram.length) {
    // Numa área, um alvo por vez: cada um tem o seu botão, e o preço aparece uma vez.
    baixo = <>{baixo}<div className="inf" data-testid="magia-surtos">
      {fase === "fim" && <button type="button" className="u opc" disabled={ocupada} onClick={() => tela.aceitar(c)} data-testid="magia-aceitar">Aceitar</button>}
      {passaram.length > 1 && <span className="rot2">Surto de Desequilíbrio</span>}
      {passaram.map((x, i) => (
        <BotaoDeSurto key={x.id} ficha={ficha} tokenId={x.de.tokenId} magista={tela.magista(x.para!.tokenId)} ocupada={ocupada} preco={passaram.length === 1} onUsar={(f, d4) => void tela.desequilibrar(x, f, d4)} data-testid={`magia-desequilibrio${i ? `-${i}` : ""}`}>
          {passaram.length === 1 ? "Surto de Desequilíbrio" : x.para!.nome}
        </BotaoDeSurto>
      ))}
      {passaram.length > 1 && <span className="prc"><PrecoDaSobrecarga ficha={ficha} /></span>}
    </div></>;
  }

  // Com um Surto a decidir, quem fecha é o Aceitar.
  const fecha = passaram.length ? undefined : onFechar;
  const pegou = funcionou(c), margem = r?.total != null && c.teste !== "Tecnomagia" ? r.total - alvoDoTeste(c, c.testada) : null, jogada = c.teste === "Tecnomagia" ? r : c.jogada ?? null;
  const forma = c.lugar?.forma === "parede" ? "Parede" : c.lugar?.forma === "domo" ? "Domo" : null, doLugar = c.alvo ?? forma ?? (c.emObjeto ? m.noObjeto?.nome : null) ?? op ?? m.nome;
  return (
    <div {...lugar} className={fecha ? "fa cx" : "fa"} role="status" data-testid="combate-magia" data-fase={fase}>
      {onComecar && <button type="button" className="botao botao--neutro botao--m botao--sobre cmc" onClick={onComecar} data-testid="troca-comecar-combate"><Swords size={14} strokeWidth={2} aria-hidden="true" />Começar combate</button>}
      {fecha && <FecharFaixa onFechar={fecha} />}
      <div className="jb"><div className="ji">
        <div className="duo">
          <Lado l={c.de} sub={nome} tokens={tokens} dado={jogada?.dado ?? null} sobrecarga={jogada?.sobrecarga} parcelas={jogada?.parcelas ?? []}
            total={jogada ? String(jogada.total ?? "") : c.teste ? String(c.cd) : ""} nota={c.teste && c.teste !== "Tecnomagia" ? (c.contraAtaque ? "Ataque" : c.golpe || doArsenal ? "CD do teste" : "CD da Vertente") : null} forte={pegou} />
          <div className="cen" style={estiloVar({ "--ac": margem === null ? "#5cc8ff" : pegou ? "#22d3aa" : "#ff9c42" })}>
            {margem !== null ? <><b>{sinal(margem)}</b><span>{margem < 0 ? "Falha" : "Sucesso"}</span></> : <IconeDaMagia magia={c.magia} tam={28} traco={1.6} />}
          </div>
          {para && para.tokenId !== c.de.tokenId ? (
            <Lado direita l={para} tokens={tokens} dado={r?.dado ?? null} sobrecarga={r?.sobrecarga} parcelas={r?.parcelas ?? []} forte={!pegou} total={r ? (r.total === null ? "–" : String(r.total)) : ""}
              sub={r ? (r.dado === null ? "Não resistiu" : c.testada ?? "") : c.testada ? `Testa ${c.testada}` : c.teste ? "Resiste" : "Recebe"} />
          ) : (
            <div className="fl d"><span className="tt" /><span><b>{doLugar}</b>{(para || doLugar !== m.nome) && <small>{c.magia === "energetica_revestimento" && c.arma ? c.arma.nome : para ? "Em si" : m.nome}</small>}</span>
              <span className="hx"><svg className="hxs" viewBox="0 0 48 48" aria-hidden="true"><polygon points="24,2 43,13 43,35 24,46 5,35 5,13" /></svg><IconeDaMagia magia={c.magia} tam={20} traco={1.7} /></span></div>
          )}
        </div>
        {magicas}
        {baixo}
      </div></div>
    </div>
  );
}

/** Uma magia de Reação que dá para usar agora, na faixa de outra pessoa. */
export interface ReacaoMagica { chave: string; magia: string; nome: string; valor: string; nota: string; mana: number; dado?: boolean; /** Quando não é um d10 na mão de quem reage. */ mao?: { tokenId: string; dados: { lados: number; cor: string }[] }; tokenId: string; usar: (forca: number) => void }
export function LinhaDeReacoes({ texto, itens, ocupada, ficar }: { texto?: string; itens: readonly ReacaoMagica[]; ocupada: boolean; ficar?: () => void }) {
  return (
    <div className="inf rxs" data-testid="magia-reacoes">
      {texto && <Espera>{texto}</Espera>}<Vao />
      {itens.map((i) => (
        <BotaoDeRolar key={i.chave} className="u opc t" disabled={ocupada} mao={i.mao ?? (i.dado ? { tokenId: i.tokenId, dados: [{ lados: 10, cor: TESTE }] } : undefined)} onRolar={i.usar} data-testid={`magia-${i.chave}`}>
          <IconeDaMagia magia={i.magia} tam={18} traco={1.7} />{i.nome}{i.mana > 0 && <small className="mnc">{i.mana} Mana</small>}<em>{i.valor}</em>{i.nota && <small>{i.nota}</small>}
        </BotaoDeRolar>
      ))}
      {ficar && <button type="button" className="botao botao--neutro" disabled={ocupada} onClick={ficar}>Ficar no lugar</button>}
    </div>
  );
}
