"use client";

/** O pé do cartão que pede uma rolagem: o que entra na conta, o ajuste e o botão. */

import { maoDoTeste } from "./dadoDeSobrecarga";
import { type ReactNode, useState } from "react";
import { ChevronRight, EyeOff, SlidersHorizontal, Sparkles } from "lucide-react";
import type { Arsenal, AtributoId } from "./arsenal";
import type { AcoesDoCartao, Bolso } from "./CartaoDeAcao";
import { LinhaDeAcao } from "./Cartao";
import { Passo, sinal } from "./FaixaDaTroca";
import { IconeDaPericia, type PericiaEscolhida } from "./ListaDePericias";
import { BotaoDeRolar } from "./mao";
import type { Participante } from "./modelo";
import { type Chave, daMagia, parcelasDasChaves } from "./noAtaque";
import { Custo } from "./pecas";
import { type AcaoDaProva, PROVAS, ajustesDaProva, ehOfensiva } from "./prova";
import type { Parcela } from "./troca";

export interface Ajuste { /** Ponto cego escolhido à mão; sem isto, vale o que o mapa diz. */ cego?: boolean; /** O mesmo, por alvo, no ataque. */ cegos?: Record<string, boolean>; atributo?: AtributoId; pericia?: string; mod: number; aberto: boolean; /** A escolha da perícia ocupa o cartão. */ lista: boolean; /** Assistente, Compilação, Enlace… */ chaves?: string[] }
export const SEM_AJUSTE: Ajuste = { mod: 0, aberto: false, lista: false };
export const conta = ({ saldo, livre, fora }: Bolso, pa: number | null) => ({ pa: fora ? null : livre && pa !== null ? 0 : pa, falta: !livre && pa !== null && pa > saldo });

/** Trocar a perícia leva junto o atributo dela; voltar à da ação volta tudo ao que era. */
export const comPericia = (aj: Ajuste, { pericia, atributo }: PericiaEscolhida, daAcao?: string | null, semAtributo?: boolean): Ajuste =>
  ({ ...aj, lista: false, ...(pericia === daAcao ? { pericia: undefined, atributo: undefined } : { pericia, ...(semAtributo ? {} : { atributo }) }) });

export function AjustesDaRolagem({ arsenal, aj, atributo, pericia, semAtributo, onMudar, children }: {
  arsenal: Arsenal; aj: Ajuste; atributo?: string; pericia?: string; semAtributo?: boolean; onMudar: (a: Ajuste) => void; children?: ReactNode;
}) {
  const escolhida = arsenal.pericias.find((x) => x.id === pericia);
  return (
    <div className="ajs">
      {!semAtributo && <div className="seg" role="group" aria-label="Atributo">
        {arsenal.atributos.map((x) => <button key={x.id} type="button" className="u" aria-pressed={x.id === atributo} onClick={() => onMudar({ ...aj, atributo: x.id })}>{x.nome} <b>{x.valor}</b></button>)}
      </div>}
      <button type="button" className="u ajp" onClick={() => onMudar({ ...aj, lista: true })} data-testid="combate-trocar-pericia">
        <span>Perícia</span><b>{escolhida?.nome ?? "Escolher"}</b><em>{escolhida?.valor}</em><ChevronRight size={13} strokeWidth={2.4} aria-hidden="true" />
      </button>
      {children}
      <div className="ajm"><span>Modificador</span><Passo tam={14} valor={aj.mod ? sinal(aj.mod) : "0"} rotulo="modificador" onMudar={(d) => onMudar({ ...aj, mod: Math.max(-20, Math.min(20, aj.mod + d)) })} /></div>
    </div>
  );
}
export const Conta = ({ parcelas }: { parcelas: readonly Parcela[] }) => parcelas.length > 0 && <span className="fm">{parcelas.map((x, i) => <span key={i}>{x.nome} <b>{sinal(x.valor)}</b></span>)}</span>;
/** Só quem joga sabe se vale neste teste. */
export const Chaves = <A extends { chaves?: string[] }>({ chaves, aj, onMudar }: { chaves: readonly Chave[]; aj: A; onMudar: (a: A) => void }) => chaves.map((c) => {
  const on = !!aj.chaves?.includes(c.id);
  return <Interruptor key={c.id} icone={<Sparkles size={16} strokeWidth={1.8} aria-hidden="true" />} nome={c.nome} valor={sinal(c.parcela.valor)} on={on} testid={`combate-chave-${c.id}`} onClick={() => onMudar({ ...aj, chaves: on ? aj.chaves!.filter((x) => x !== c.id) : [...(aj.chaves ?? []).filter((x) => !(c.id.startsWith("enlace:") && x.startsWith("enlace:"))), c.id] })} />;
});
export const Interruptor = ({ icone, nome, valor, on, testid, onClick }: { icone: ReactNode; nome: string; valor?: string; on: boolean; testid?: string; onClick: () => void }) => (
  <button type="button" className="u alv" aria-pressed={on} onClick={onClick} data-testid={testid}>{icone}{nome}{valor && <em>{valor}</em>}</button>
);
/** O mapa liga o Ponto cego quando o ataque vem de trás; a mão de quem joga vale mais. */
export const comPontoCego = (aj: Ajuste, atras: boolean): boolean => aj.cego ?? atras;
export const trocarPontoCego = (aj: Ajuste, atras: boolean): Ajuste => { const novo = !comPontoCego(aj, atras); return { ...aj, cego: novo === atras ? undefined : novo }; };
/** Contra um dos alvos: cada um pode estar de costas ou não. */
export const cegoContra = (aj: Ajuste, id: string, atras: boolean): boolean => aj.cegos?.[id] ?? atras;
export const trocarCegoContra = (aj: Ajuste, id: string, atras: boolean): Ajuste => { const { [id]: _, ...outros } = aj.cegos ?? {}, novo = !cegoContra(aj, id, atras); return { ...aj, cegos: novo === atras ? outros : { ...outros, [id]: novo } }; };
/** Na linha de um dos alvos. */
export const PontoCegoDoAlvo = ({ on, nome, onClick, testid }: { on: boolean; nome: string; onClick: () => void; testid?: string }) => (
  <button type="button" className="u pcl" aria-pressed={on} aria-label={`Ponto cego contra ${nome}`} onClick={onClick} data-testid={testid}>Ponto cego<em>+1</em><span className="swv" aria-pressed={on}><i /></span></button>
);
interface PropsDoPontoCego { aj: Ajuste; atras: boolean; onMudar: (a: Ajuste) => void }
/** Pelas costas: aparece sozinho, já ligado. */
export const PontoCegoPelasCostas = ({ aj, atras, onMudar }: PropsDoPontoCego) => atras && (
  <button type="button" className="u alv pcg" aria-pressed={comPontoCego(aj, atras)} onClick={() => onMudar(trocarPontoCego(aj, atras))} data-testid="combate-pelas-costas">
    <EyeOff size={16} strokeWidth={1.8} aria-hidden="true" />Ponto cego<em>+1</em><span className="swv" aria-pressed={comPontoCego(aj, atras)}><i /></span>
  </button>
);
/** De frente, no ajuste: o alvo não percebe o ataque. */
export const PontoCegoNoAjuste = ({ aj, atras, onMudar }: PropsDoPontoCego) => !atras && (
  <button type="button" className="u ajm" aria-pressed={!!aj.cego} onClick={() => onMudar(trocarPontoCego(aj, atras))} data-testid="combate-ponto-cego"><span>Ponto cego</span><span className="swv" aria-pressed={!!aj.cego}><i /></span></button>
);
export const BotaoDeAjustar = ({ aj, onMudar }: { aj: Ajuste; onMudar: (a: Ajuste) => void }) => (
  <button type="button" className="botao botao--neutro botao--icone ajb" aria-label="Ajustar rolagem" aria-expanded={aj.aberto} onClick={() => onMudar({ ...aj, aberto: !aj.aberto, lista: false })} data-testid="combate-ajustar"><SlidersHorizontal size={20} strokeWidth={1.8} /></button>
);

/** Usar Perícia começa pela escolha: a pessoa pode não ter nenhuma em mente que o livro sugira. */
export const ajusteInicial = (acao: AcaoDaProva): Ajuste => (acao === "pericia" ? { ...SEM_AJUSTE, lista: true } : SEM_AJUSTE);
/** O mesmo, com a perícia já escolhida na ficha. */
export const ajusteComPericia = (acao: AcaoDaProva, id: string | undefined, arsenal: Arsenal | null): Ajuste => {
  const x = arsenal?.pericias.find((q) => q.id === id);
  if (!x) return ajusteInicial(acao);
  return { ...ajusteInicial(acao), lista: false, ...(acao !== "pericia" && x.id === PROVAS[acao].pericia ? {} : { pericia: x.id, atributo: x.atributo }) };
};

/** Uma ação menor com teste. `aj` mora no cartão: ele muda de altura quando o ajuste abre. */
export function Teste({ acao, nome, quem, alvoId, pa = PROVAS[acao].pa, aj, onAjuste, bolso, acoes, onRolar }: {
  /** O que o botão diz, quando não é o nome da ação. */ nome?: string;
  acao: AcaoDaProva; quem: Participante; alvoId: string | null; pa?: number; aj: Ajuste; onAjuste: (a: Ajuste) => void; bolso: Bolso; acoes: AcoesDoCartao; /** Quando o caminho vem junto. */ onRolar?: (escolha: { atributoId: string; periciaId: string; ajuste: number; chaves?: string[]; pontoCego?: boolean; magista?: boolean }, forca: number) => void;
}) {
  const { arsenal } = acoes, def = PROVAS[acao];
  if (!arsenal) return null;
  const atributo = arsenal.atributos.find((x) => x.id === (aj.atributo ?? def.atributo)), pericia = arsenal.pericias.find((x) => x.id === (aj.pericia ?? (acao === "pericia" ? "" : def.pericia)));
  const chaves = acoes.chavesDe(pericia?.id ?? null);
  const contra = ehOfensiva(acao) ? alvoId : null, atras = !!contra && acoes.pelasCostas(contra), pontoCego = !!contra && comPontoCego(aj, atras);
  const parcelas: Parcela[] = [
    ...(atributo ? [{ nome: atributo.nome, valor: atributo.valor }] : []), ...(pericia ? [{ nome: pericia.nome, valor: pericia.valor }] : []),
    ...ajustesDaProva(quem.estado, alvoId ? acoes.estadoDe(alvoId) : null, { acao, pericia: pericia?.id ?? def.pericia, atributo: atributo?.id ?? def.atributo, quemId: quem.id, alvoId, rodada: acoes.rodada, pontoCego }).ajustes,
    ...daMagia(acoes.efeitos, quem.id, pericia?.id ?? null), ...parcelasDasChaves(chaves, aj.chaves),
    ...(aj.mod ? [{ nome: "Ajuste", valor: aj.mod }] : []),
  ];
  const escolha = { magista: arsenal.magista, atributoId: atributo?.id ?? def.atributo, periciaId: pericia?.id ?? def.pericia, ajuste: aj.mod, ...(aj.chaves?.length ? { chaves: aj.chaves } : {}), ...(pontoCego ? { pontoCego: true } : {}) };
  const livre = acao === "pericia";
  return (
    <>
      {livre && pericia && (
        // A mesma linha da arma no ataque: clicar nela volta à lista.
        <div className="ats"><LinhaDeAcao on tipo={`pre ${pericia.atributo}`} aria-pressed onClick={() => onAjuste({ ...aj, lista: true })} data-testid="combate-pericia-escolhida"
          icone={<IconeDaPericia id={pericia.id} tam={21} traco={1.6} />} nome={pericia.nome}
          sub={<small className="mln">{atributo && <><span className="mpa"><span>{atributo.nome} {sinal(atributo.valor)}</span></span><span className="bol" aria-hidden="true" /></>}<span className="mpa"><span>Perícia {sinal(pericia.valor)}</span></span></small>}
          valor={<span className="dnc"><span className="dnv"><b>{sinal(parcelas.reduce((n, x) => n + x.valor, 0))}</b>no teste</span></span>} custo={!bolso.fora && <Custo {...conta(bolso, pa)} />} /></div>
      )}
      <PontoCegoPelasCostas aj={aj} atras={atras} onMudar={onAjuste} />
      {aj.aberto && <AjustesDaRolagem arsenal={arsenal} aj={aj} atributo={atributo?.id} pericia={pericia?.id} onMudar={onAjuste}>{contra && <PontoCegoNoAjuste aj={aj} atras={atras} onMudar={onAjuste} />}</AjustesDaRolagem>}
      <Chaves chaves={chaves} aj={aj} onMudar={onAjuste} />
      <div className="pf">
        {/* Atributo e Perícia já estão na linha de cima. */}
        <Conta parcelas={livre ? parcelas.slice((atributo ? 1 : 0) + (pericia ? 1 : 0)) : parcelas} />
        <span className="pfb">
          <BotaoDeAjustar aj={aj} onMudar={onAjuste} />
          <BotaoDeRolar className="botao botao--solid" disabled={acoes.ocupada || !pericia} data-testid="combate-tentar" mao={{ tokenId: quem.id, dados: maoDoTeste(quem.lado === "pj" ? "#00d4ff" : "#ff6b7d", arsenal.magista) }}
            onRolar={(f) => (onRolar ? onRolar(escolha, f) : acoes.onTentar({ deTokenId: quem.id, acao, paraTokenId: alvoId, ...escolha }, f))}>{nome ?? (livre ? "Rolar" : def.nome)}<Custo {...conta(bolso, pa)} /></BotaoDeRolar>
        </span>
      </div>
    </>
  );
}
