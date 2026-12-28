"use client";

/** No lugar da faixa da troca: o preparo de uma magia que vai para o mapa e o que acontece depois de conjurada. */

import { FecharFaixa } from "./AbasDasFaixas";
import { type ReactNode, useEffect, useState } from "react";
import { Shield, SlidersHorizontal, Undo2, Wind } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { type ConjuracaoLida, alcanceDoEmpurrao, dadosDepois, faseDe, fraseDe, funcionou, oQueContar } from "./conjuracao";
import { BotaoDeSurto, PrecoDaSobrecarga } from "./BotaoDeSurto";
import { useRecursosDoToken } from "./CartaoDeRecursos";
import { EscolhasDaMagia, type MagiaDeQuem } from "./EscolhasDaMagia";
import { Espera, Lado, Passo, Vao, sinal } from "./FaixaDaTroca";
import { IconeDaMagia } from "./icones";
import { dadosDaConjuracao, magiaDoCombate, noNivel, pagaReacao, testaTecnomagia } from "./magias";
import { BotaoDeRolar } from "./mao";
import type { Preparo } from "./mira";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { Custo, estiloVar } from "./pecas";
import type { Lutador } from "./troca";
import type { Character } from "@/lib/character";
import { SurtosDaMagia, maoDosSurtos, surtosDoPreparo } from "./SurtosDaMagia";
import { impactoNaMagia, nomesDosSurtos } from "./surtos";
import type { ConjuracaoNaTela } from "./useConjuracao";
import { type Livre, useLugarDaFaixa } from "./useLugarDaFaixa";

type Tokens = ReadonlyMap<string, TokenApresentacao>;
const DADO = "#5cc8ff", TESTE = "#9fb4c7", DANO = "#ff5f74";

/** Os dados que o botão de conjurar põe na mão. */
export function maoDaMagia(tokenId: string, m: MagiaDeQuem, x: Preparo, hostil = false, ficha?: Character | null, livre = false) {
  const daMagia = dadosDaConjuracao(m, x.escolha, x.noObjeto), surtos = surtosDoPreparo(m, x, livre), impacto = surtos.impacto && daMagia.length ? impactoNaMagia(m, x.escolha, x.noObjeto, ficha) : null;
  const lados = [...daMagia, ...Array.from({ length: impacto?.dados ?? 0 }, () => impacto!.lados), ...(testaTecnomagia(m, x.protegido, hostil) ? [10] : [])];
  const dados = [...lados.map((l) => ({ lados: l, cor: DADO })), ...maoDosSurtos(ficha, surtos)];
  return dados.length ? { tokenId, dados } : undefined;
}

export function PainelDaMagia({ quem, tokens, m, x, carga, ficha, aviso, pronto, alternativa, livre, falta, ocupada, onMudar, onConjurar, onCancelar }: {
  quem: Lutador; tokens: Tokens; m: MagiaDeQuem; x: Preparo; carga?: { subtipo: string | null } | null;
  ficha?: Character | null; aviso: string | null; pronto: boolean; /** Outro jeito de usar: num objeto, ou sem alvo. */ alternativa?: { nome: string; onClick: () => void };
  livre: boolean; falta: boolean; ocupada: boolean; onMudar: (x: Preparo) => void; onConjurar: ((forca: number) => void) | null; onCancelar: () => void;
}) {
  const lugar = useLugarDaFaixa(), reacao = pagaReacao(m), mana = noNivel(m, x.nivel, x.esferas).mana;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancelar(); } };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [onCancelar]);
  return (
    <div {...lugar} className="fa" role="dialog" aria-label={m.nome} data-testid="combate-preparo">
      <div className="jb"><div className="ji">
        {/* Esperando o alvo, só o aviso: as escolhas ficam no cartão de quem vai receber. */}
        {onConjurar && <div className="duo vs mo">
          <Lado l={quem} sub={m.nome} dado={null} parcelas={[]} total="" forte={false} tokens={tokens} />
          <div className="mop"><EscolhasDaMagia m={m} x={x} carga={carga} ficha={ficha} livre={livre} painel onMudar={onMudar} /></div>
        </div>}
        <div className="inf">
          {aviso && <Espera>{onConjurar ? aviso : `${m.nome}: ${aviso}`}</Espera>}<Vao />
          <button type="button" className="u bt" onClick={onCancelar} data-testid="magia-cancelar">Cancelar</button>
          {alternativa && <button type="button" className="u bt" disabled={ocupada} onClick={alternativa.onClick} data-testid="magia-alternativa">{alternativa.nome}</button>}
          {onConjurar && (
            <BotaoDeRolar className="u prim" disabled={!pronto || ocupada} mao={maoDaMagia(quem.tokenId, m, x, false, ficha, livre)} onRolar={onConjurar} data-testid="magia-conjurar">
              Conjurar<Custo pa={livre ? 0 : m.pa - (x.carga ? 1 : 0) - surtosDoPreparo(m, x, livre).urgencia} mana={mana} falta={falta} reacao={reacao} />
            </BotaoDeRolar>
          )}
        </div>
      </div></div>
    </div>
  );
}

/** Área em que todos testam: não há o que escolher, então o botão fica colado nela. Esc larga. */
export function RotuloDaArea({ quem, m, x, lugar, conta, pronto, livre, falta, ocupada, ficha, onMudar, onConjurar, onCancelar }: {
  ficha?: Character | null; onMudar: (x: Preparo) => void; quem: Lutador; m: MagiaDeQuem; x: Preparo; lugar: { x: number; y: number; abaixo: boolean }; conta: string; pronto: boolean;
  livre: boolean; falta: boolean; ocupada: boolean; onConjurar: (forca: number) => void; onCancelar: () => void;
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancelar(); } };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [onCancelar]);
  const [aberto, setAberto] = useState(false);
  return (
    <div className={`cha${lugar.abaixo ? " bx" : ""}${pronto ? "" : " so"}`} style={{ left: lugar.x, top: lugar.y }} role="dialog" aria-label={m.nome} data-testid="combate-preparo">
      <div className="chi">
        <span className="cht"><em>{m.nome}</em><b>{conta}</b></span>
        {pronto && !!ficha && <button type="button" className="u bt" aria-expanded={aberto} aria-pressed={aberto} onClick={() => setAberto((v) => !v)} data-testid="magia-abrir-surtos">Surtos</button>}
        {pronto && (
          <BotaoDeRolar className="u prim" disabled={ocupada} mao={maoDaMagia(quem.tokenId, m, x, false, ficha, livre)} onRolar={onConjurar} data-testid="magia-conjurar">
            Conjurar<Custo pa={livre ? 0 : m.pa - surtosDoPreparo(m, x, livre).urgencia} mana={noNivel(m, x.nivel, x.esferas).mana} falta={falta} />
          </BotaoDeRolar>
        )}
      </div>
      {pronto && aberto && <div className="chs"><SurtosDaMagia m={m} x={x} ficha={ficha} livre={livre} painel onMudar={onMudar} /></div>}
    </div>
  );
}

const plural = (c: ConjuracaoLida["custo"]) => [c.reacao ? "1 Reação" : c.pa ? `${c.pa} PA` : "", c.mana + c.temporaria ? `${c.mana + c.temporaria} Mana` : ""].filter(Boolean).join(" e ");

export function FaixaDaConjuracao({ tela, c, trilha, narrador, tokens, campaignId, ocupada, magicas, livre, onFechar, onErro }: {
  tela: ConjuracaoNaTela; /** O X: tira da frente, sem decidir nada. */ onFechar?: () => void; c: ConjuracaoLida; trilha: EstadoTrilha; narrador: boolean; tokens: Tokens; ocupada: boolean; /** Contravetor e Sobressalto de quem olha. */ magicas?: ReactNode; livre: Livre | null; campaignId: string; onErro: (e: string) => void;
}) {
  const lugar = useLugarDaFaixa(livre), m = magiaDoCombate(c.magia)!, fase = faseDe(c), { para, resposta: r } = c;
  const [respondendo, setRespondendo] = useState(false), [reacao, setReacao] = useState(true), [ajuste, setAjuste] = useState(0), [ajustando, setAjustando] = useState(false);
  useEffect(() => { setRespondendo(false); setReacao(true); setAjuste(0); setAjustando(false); }, [c.id, fase]);
  const testes = tela.testes(c) ?? [], meu = tela.meu(c.de), op = m.escolhas?.[c.escolha]?.nome;
  const quem = trilha.participantes.find((x) => x.id === para?.tokenId), livres = quem ? reacoesRestantes(quem) : 1;
  const nome = c.tipo === "pisar" ? op ?? m.nome : c.tipo === "repetir" ? `Repetir ${c.testada ?? "o teste"}` : [m.nome, c.esferas ?? op].filter(Boolean).join(" · ");
  const gasto = plural(c.custo), comSurtos = nomesDosSurtos((c.surtos ?? []).map((s) => s.tipo));
  const passaram = fase === "dano" || fase === "fim" ? tela.passaram(c) : [];
  const ficha = useRecursosDoToken(campaignId, passaram.length ? c.de.tokenId : null, 0, onErro).dados?.character;

  const recusar = <button type="button" className="u bt" disabled={ocupada} onClick={() => void tela.cancelar(c)} data-testid="magia-recusar">{narrador ? "Recusar" : "Cancelar"}</button>;
  const esperar = (texto: string, por?: string) => (
    <div className="inf p" style={{ justifyContent: por || meu ? "flex-start" : "center", paddingLeft: 24 }}><Espera>{texto}</Espera>{(por || meu) && <Vao />}
      {por && <button type="button" className="u bt" style={{ height: 34 }} onClick={() => setRespondendo(true)} data-testid="magia-responder">Responder por {por}</button>}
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
            {defende && (
              <button type="button" className="u sw2" aria-pressed={usa} disabled={livres < 1} onClick={() => setReacao((v) => !v)}>
                <i /><span className="x">Reação<span className="rq">{Array.from({ length: quem?.reacoesTotal ?? 1 }, (_, i) => <i key={i} className={i < livres - (usa ? 1 : 0) ? "c" : i < livres ? "p" : ""} />)}</span></span>
              </button>
            )}
            {testes.map((t) => {
              const n = Math.max(1, c.cd - t.bonus - ajuste + (defende && !usa ? 2 : 0));
              return (
                <BotaoDeRolar key={t.testada} className="u opc t" disabled={ocupada} mao={{ tokenId: para.tokenId, dados: [{ lados: 10, cor: TESTE }] }} data-testid="magia-rolar-teste"
                  onRolar={(f) => void tela.responder(c, { testada: t.testada, reacao: usa, ajuste }, f)}>
                  {t.testada === "Esquivar" ? <Wind size={19} strokeWidth={1.7} /> : t.testada === "Bloquear" ? <Shield size={19} strokeWidth={1.7} /> : null}
                  {defende ? t.testada : `Rolar ${t.testada}`}<em>{n > 10 ? "" : n === 10 ? "10" : `${n}+`}</em><small>{n > 10 ? "Não alcança" : "no dado"}</small>
                </BotaoDeRolar>
              );
            })}
            {!testes.length && <Vao />}
            <button type="button" className="u opc n" disabled={ocupada} onClick={() => void tela.responder(c, { testada: c.testada!, reacao: false, ajuste: 0, semDefesa: true }, 0)}>{defende ? "Não defender" : "Não resistir"}</button>
            <button type="button" className="u ajb" aria-label="Ajustar rolagem" aria-expanded={ajustando} onClick={() => setAjustando((v) => !v)}><SlidersHorizontal size={20} strokeWidth={1.8} /></button>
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
        <button type="button" className="u bt" disabled={ocupada} onClick={() => void tela.liberar(c, { passou: false })}>Não passou</button>
        <button type="button" className="u prim" disabled={ocupada} onClick={() => void tela.liberar(c, { passou: true })} data-testid="magia-liberar">Passou</button>
      </div>
    );
  } else if (fase === "dano") {
    baixo = meu || (narrador && respondendo) ? (
      <div className="inf p" style={{ justifyContent: "flex-end" }}><span className="rot2">Dano <b style={{ font: "inherit", color: "#eaf6ff" }}>{dadosDepois(c).length - (c.impacto === 2 ? 1 : 0)}d{dadosDepois(c)[0]}+{c.vertente}</b></span>
        <BotaoDeRolar className="u prim" style={{ height: 38 }} disabled={ocupada} mao={{ tokenId: c.de.tokenId, dados: dadosDepois(c).map((lados) => ({ lados, cor: DANO })) }} onRolar={(f) => void tela.rolarDado(c, f)} data-testid="magia-dano">Rolar o dano</BotaoDeRolar></div>
    ) : esperar(`${c.de.nome} rola o dano`, narrador ? c.de.nome : undefined);
  } else if (fase === "item") {
    baixo = meu || (narrador && respondendo) ? (
      <div className="inf"><span className="rot2">{para!.nome} solta</span>
        {c.itens!.map((i) => <button key={i.id} type="button" className="u opc" disabled={ocupada} onClick={() => void tela.soltarItem(c, i.id)} data-testid="critico-item">{i.nome}</button>)}
      </div>
    ) : esperar(`${c.de.nome} escolhe o item`, narrador ? c.de.nome : undefined);
  } else if (fase === "destino") baixo = <div className="inf p"><Espera>{meu ? `Clique para onde levar, até ${alcanceDoEmpurrao(c)} m` : `${c.de.nome} escolhe para onde levar`}</Espera></div>;
  else if (fase === "freio") {
    const [so] = c.segura!.por, decide = c.segura!.por.length === 1 && tela.meu({ tokenId: so, characterId: null, nome: "", pn: false });
    baixo = <div className="inf">{frase(fraseDe(c))}<Vao />{(narrador || decide) && magicas && <button type="button" className="u bt" disabled={ocupada} onClick={() => void tela.soltar(c)} data-testid="magia-soltar">Deixar seguir</button>}</div>;
  } else if (fase === "saida") baixo = magicas ? null : <div className="inf p"><Espera>{`${para!.nome} sai do lugar`}</Espera></div>;
  else if (fase === "fim" && tela.esperando(c)) baixo = esperar("O narrador escolhe o teste");
  else if (fase === "fim") {
    const dano = c.fim!.dano;
    baixo = (
      <div className="inf">
        {c.desfeita ? frase(c.golpe ? "Teste desfeito" : "Magia desfeita", "") : dano && c.tipo !== "atingir" && !(m.golpe && !funcionou(c)) ? <span className="dnn"><b>{dano}</b><span><b>{fraseDe(c)}</b><small><span>de dano{gasto && <> · Gasta <em>{gasto}</em></>}</span></small></span></span> : frase((narrador && oQueContar(c)) || fraseDe(c))}
        <Vao />{narrador && !c.desfeita && <button type="button" className="u bt" disabled={ocupada} onClick={() => void tela.desfazer(c)} data-testid="magia-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button>}
      </div>
    );
  } else baixo = <div className="inf">{frase(fraseDe(c))}</div>;
  if (passaram.length) {
    // Numa área, um alvo por vez: cada um tem o seu botão, e o preço aparece uma vez.
    baixo = <>{baixo}<div className="inf" data-testid="magia-surtos">
      {fase === "fim" && <button type="button" className="u opc" disabled={ocupada} onClick={() => tela.aceitar(c)} data-testid="magia-aceitar">Aceitar</button>}
      {passaram.length > 1 && <span className="rot2">Surto de Desequilíbrio</span>}
      {passaram.map((x, i) => (
        <BotaoDeSurto key={x.id} ficha={ficha} tokenId={x.de.tokenId} ocupada={ocupada} preco={passaram.length === 1} onUsar={(f, d4) => void tela.desequilibrar(x, f, d4)} data-testid={`magia-desequilibrio${i ? `-${i}` : ""}`}>
          {passaram.length === 1 ? "Surto de Desequilíbrio" : x.para!.nome}
        </BotaoDeSurto>
      ))}
      {passaram.length > 1 && <span className="prc"><PrecoDaSobrecarga ficha={ficha} /></span>}
    </div></>;
  }

  // Com um Surto a decidir, quem fecha é o Aceitar.
  const fecha = passaram.length ? undefined : onFechar;
  const pegou = funcionou(c), margem = r?.total != null && c.teste !== "Tecnomagia" ? r.total - c.cd : null;
  const forma = c.lugar?.forma === "parede" ? "Parede" : c.lugar?.forma === "domo" ? "Domo" : null, doLugar = c.alvo ?? forma ?? (c.emObjeto ? m.noObjeto?.nome : null) ?? op ?? m.nome;
  return (
    <div {...lugar} className={fecha ? "fa cx" : "fa"} role="status" data-testid="combate-magia" data-fase={fase}>
      {fecha && <FecharFaixa onFechar={fecha} />}
      <div className="jb"><div className="ji">
        <div className="duo">
          <Lado l={c.de} sub={nome} tokens={tokens} dado={c.teste === "Tecnomagia" ? r?.dado ?? null : null} parcelas={c.teste === "Tecnomagia" ? r?.parcelas ?? [] : []}
            total={c.teste === "Tecnomagia" ? String(r?.total ?? "") : c.teste ? String(c.cd) : ""} nota={c.teste && c.teste !== "Tecnomagia" ? (c.golpe ? "CD do teste" : "CD da Vertente") : null} forte={pegou} />
          <div className="cen" style={estiloVar({ "--ac": margem === null ? "#5cc8ff" : pegou ? "#22d3aa" : "#ff9c42" })}>
            {margem !== null ? <><b>{sinal(margem)}</b><span>{margem < 0 ? "Falha" : "Sucesso"}</span></> : <IconeDaMagia magia={c.magia} tam={28} traco={1.6} />}
          </div>
          {para && para.tokenId !== c.de.tokenId ? (
            <Lado direita l={para} tokens={tokens} dado={r?.dado ?? null} parcelas={r?.parcelas ?? []} forte={!pegou} total={r ? (r.total === null ? "–" : String(r.total)) : ""}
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
          <IconeDaMagia magia={i.magia} tam={18} traco={1.7} />{i.nome}<small className="mnc">{i.mana} Mana</small><em>{i.valor}</em><small>{i.nota}</small>
        </BotaoDeRolar>
      ))}
      {ficar && <button type="button" className="u bt" disabled={ocupada} onClick={ficar}>Ficar no lugar</button>}
    </div>
  );
}
