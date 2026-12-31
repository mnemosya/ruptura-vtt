"use client";

/** Quem caiu: o marcador, o fim da rodada e o menu de quem está em Colapso. */

import { maoDoTeste } from "./dadoDeSobrecarga";
import { useState } from "react";
import { Footprints, HeartCrack, VenetianMask } from "lucide-react";
import type { Character } from "@/lib/character";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import { Linha } from "./Cartao";
import { type AcoesDoCartao, type Bolso, Moldura, trocandoPericia } from "./CartaoDeAcao";
import { BRASA, PrecoDaSobrecarga } from "./BotaoDeSurto";
import { CD_DO_COLAPSO } from "@/lib/character/collapse";
import { type EstadoDoCorpo, type Queda, type ResultadoDoFim, dadoDoFim, emColapso, movimentoDaQueda, nivel, nomeDaQueda, pendenteNoFim, quedasDe, testaNoFim, ultimoTeste } from "./estado";
import { BotaoDeRolar } from "./mao";
import { type Ajuste, SEM_AJUSTE, Teste } from "./Teste";
import { type EstadoTrilha, type Participante, andarDe } from "./modelo";
import { Retrato, corDoLado, estiloVar } from "./pecas";
import { useLugarDaFaixa } from "./useLugarDaFaixa";

/** Os três segmentos: vermelhos, ou cinza com o marcador parado. */
export const segmentos = (q: Queda) => [0, 1, 2].map((i) => (i >= q.seg ? "v" : q.estavel ? "e" : ""));
export const Segmentos = ({ q }: { q: Queda }) => <span className="sgc" aria-label={`${q.seg} de 3`}>{segmentos(q).map((c, i) => <i key={i} className={c || undefined} />)}</span>;
const atributo = (q: Queda) => (q.dim === "mente" ? "Mente" : "Corpo");
const comMarcador = (e: EstadoDoCorpo) => quedasDe(e).filter((q) => q.marcador && !q.fim);
/** O Dado de Sobrecarga passaria e o Normal não: quem joga escolhe. */
export interface EscolhaDoColapso { id: string; dim: Queda["dim"]; normal: number; sobrecarga: number; ficha: Character }
const bonus = (n: number) => (n < 0 ? `–${-n}` : `+${n}`);

/** No lugar das ações, na barra de quem caiu. */
export function EstadoNaBarra({ e }: { e: EstadoDoCorpo }) {
  const q = e.queda, marcadores = comMarcador(e), correndo = marcadores.filter((x) => !x.estavel);
  const texto = q?.fim ? null : !marcadores.length ? "Sem ações nem Reações" : !correndo.length ? "Marcador parado pelo Kit de Estabilização" : `Teste de ${correndo.map(atributo).join(" e de ")} no fim da rodada`;
  return (
    <div className={emColapso(q) ? (q.dim === "mente" ? "rec cai pu me" : "rec cai pu") : "rec cai"} data-testid="combate-caido">
      {marcadores.map((x) => <Segmentos key={x.dim} q={x} />)}
      <span className="cdt"><b>{nomeDaQueda(e)}</b>{texto && <small>{texto}</small>}</span>
    </div>
  );
}

/** A linha do marcador no cartão de recursos; clicar num segmento acerta à mão. */
export function MarcadorNoCartao({ q, onMudar }: { q: Queda; onMudar?: (seg: number) => void }) {
  if (!q.marcador || q.fim) return null;
  return (
    <span className={q.estavel ? "clp pk" : q.dim === "mente" ? "clp pu me" : "clp pu"} data-testid="combate-marcador">
      <b>{q.dim === "mente" ? "Colapso mental" : "Colapso físico"}</b>
      <span className="sgc">{[1, 2, 3].map((n) => <button key={n} type="button" className={`u ${n <= q.seg ? "sg1" : "sg0"}`} disabled={!onMudar} aria-label={`Marcador em ${n === q.seg ? n - 1 : n} de 3`} onClick={() => onMudar?.(n === q.seg ? n - 1 : n)}><i /></button>)}</span>
      {q.estavel && <em>Parado</em>}
    </span>
  );
}

const Rosto = ({ p, token }: { p: Participante; token: TokenApresentacao | undefined }) => <span className="ps" style={estiloVar({ "--k": corDoLado(p.lado) })}><Retrato token={token} lado={p.lado} /></span>;

export function FimDaRodada({ trilha, tokens, narrador, ocupada, magista, podeRolar, escolha, onTestar, onEscolher, onResolver, onPassar }: {
  trilha: EstadoTrilha; tokens: ReadonlyMap<string, TokenApresentacao>; narrador: boolean; ocupada: boolean; podeRolar: (id: string) => boolean;
  /** Rola os dois dados. */ magista: (tokenId: string) => boolean; escolha: EscolhaDoColapso | null; onTestar: (p: Participante, q: Queda, forca: number) => void; onEscolher: (usar: boolean) => void; onResolver: () => void; onPassar: () => void;
}) {
  const lugar = useLugarDaFaixa(), { fim, rodada } = trilha;
  const falta = fim ? pendenteNoFim(trilha.participantes, rodada, fim) : null;
  const quem = (id: string) => trilha.participantes.find((p) => p.id === id);
  const efeitos: { id: string; slug: string; nivel: number; r: ResultadoDoFim | null }[] = [...(fim ?? []).map((r) => ({ ...r, r })), ...(falta?.efeitos ?? []).map((x) => ({ ...x, r: null }))];
  const caidos = trilha.participantes.flatMap((p) => quedasDe(p.estado).filter((q) => q.marcador && (ultimoTeste(q) || (!!fim && (testaNoFim(q, rodada) || q.teste?.rodada === rodada)))).map((q) => ({ p, q })));
  if (!fim && !caidos.length) return null;
  return (
    <div {...lugar} className="fa" role="dialog" aria-label={fim ? "Fim da rodada" : "Último teste"} style={{ ...lugar.style, width: 720 }} data-testid="combate-fim">
      <div className="jb"><div className="ji fr">
        <div className="cb2">
          <span className="jtit" style={{ flex: 1 }}>{fim ? `Fim da rodada ${rodada}` : "Colapso"}</span>
          {fim && narrador && (
            <button type="button" className="botao botao--solid" disabled={ocupada} onClick={falta!.efeitos.length ? onResolver : onPassar} data-testid="combate-fim-botao">
              {falta!.efeitos.length ? "Resolver" : `Começar a rodada ${rodada + 1}`}
            </button>
          )}
        </div>
        {efeitos.map(({ id, slug, nivel, r }) => {
          const p = quem(id);
          if (!p) return null;
          const nome = CONDICOES[slug as CondicaoSlug]?.rotulo ?? slug, passou = r && r.valor === null;
          return (
            <div key={`${id}${slug}`} className="lnf">
              <Rosto p={p} token={tokens.get(id)} /><b>{p.nome}</b><span className="e">{nome} {nivel}</span>
              {r ? <span className={passou ? "r g" : "r"}>{passou ? "Resistiu" : `–${r.valor} PV`}</span> : <span className="r q">1d{dadoDoFim(slug as "sangrando", nivel)}</span>}
            </div>
          );
        })}
        {caidos.map(({ p, q }) => {
          const ultimo = ultimoTeste(q), pede = ultimo || (!!fim && testaNoFim(q, rodada)), t = q.teste, seu = podeRolar(p.id), escolhe = pede && escolha?.id === p.id && escolha.dim === q.dim ? escolha : null;
          return (
            <div key={`${p.id}${q.dim}`} className="lnf clr" data-testid={`combate-colapso-${p.id}-${q.dim}`}>
              <Rosto p={p} token={tokens.get(p.id)} /><b>{p.nome}</b><Segmentos q={q} />
              <span className="e">{escolhe ? "Falhou" : pede ? (ultimo ? "Último teste · só passa com 10" : `Teste de ${atributo(q)} ${bonus(q.bonus)} · CD ${CD_DO_COLAPSO}`) : t?.passou ? "Resiste mais uma rodada" : q.fim ? nomeDaQueda(p.estado) : "O marcador avança 1"}</span>
              {!pede && t && <span className={t.passou ? "r t g" : "r t"}>{t.total}</span>}
              {escolhe && (
                <span className="ec2">
                  <button type="button" className="botao botao--neutro botao--m" disabled={ocupada} onClick={() => onEscolher(false)} data-testid="combate-colapso-normal">Ficar com {escolhe.normal}</button>
                  <button type="button" className="u opc so" disabled={ocupada} onClick={() => onEscolher(true)} data-testid="combate-colapso-sobrecarga"><i className="lo1" />Trocar por<em>{escolhe.sobrecarga}</em><PrecoDaSobrecarga ficha={escolhe.ficha} /></button>
                </span>
              )}
              {pede && !escolhe && seu && emColapso(q) && (
                <BotaoDeRolar className={narrador ? "botao botao--neutro botao--m" : "botao botao--solid"} disabled={ocupada} mao={{ tokenId: p.id, dados: maoDoTeste("#ff5f74", magista(p.id)) }} onRolar={(f) => onTestar(p, q, f)} data-testid="combate-colapso-rolar">
                  {narrador ? `Rolar por ${p.nome}` : "Rolar"}
                </BotaoDeRolar>
              )}
            </div>
          );
        })}
      </div></div>
    </div>
  );
}

/** O menu de quem caiu, aberto no próprio token: o que ainda dá para fazer no turno. */
export function CartaoDoCaido({ ancora, folga, p, bolso, acoes, onMover, onUsarMarcador, onFechar }: {
  ancora: { x: number; y: number }; folga: number; p: Participante; bolso: Bolso; /** `null` = sem a ficha à mão. */ acoes: AcoesDoCartao | null; onMover: () => void; /** Só o narrador, num PN sem marcador. */ onUsarMarcador?: () => void; onFechar: (direito?: boolean) => void;
}) {
  const e = p.estado, como = movimentoDaQueda(e), metros = p.mov?.sobra ?? andarDe(p), arsenal = acoes?.arsenal ?? null;
  const [fingindo, setFingindo] = useState(false), [aj, setAj] = useState<Ajuste>(SEM_AJUSTE);
  const base = { ancora, folga, abaixo: true, onFechar };
  if (fingindo && acoes) return (
    <Moldura {...base} tipo="apo lx" titulo={p.nome} sub="Fingir-se de morto" refazer={`${aj.aberto}${aj.lista}`} onVoltar={() => { setFingindo(false); setAj(SEM_AJUSTE); }} {...trocandoPericia({ acao: "fingir", arsenal, aj, onAjuste: setAj })}>
      <div className="seg" role="group" aria-label="Perícia">
        {(["furtividade", "influencia"] as const).map((id) => {
          const x = arsenal?.pericias.find((y) => y.id === id);
          return x && <button key={id} type="button" className="u" aria-pressed={(aj.pericia ?? "furtividade") === id} onClick={() => setAj({ ...aj, pericia: id === "furtividade" ? undefined : id, atributo: id === "furtividade" ? undefined : x.atributo })}>{x.nome} <b>{x.valor}</b></button>;
        })}
      </div>
      <Teste acao="fingir" quem={p} alvoId={null} aj={aj} onAjuste={setAj} bolso={bolso} acoes={acoes} />
    </Moldura>
  );
  return (
    <Moldura {...base} tipo="vc" titulo={p.nome} sub={nomeDaQueda(e)}>
      <div className="ls">
        {como && metros > 0 && <Linha icone={<Footprints size={18} strokeWidth={1.7} aria-hidden="true" />} nome={como} sub={como === "Arrastar-se" ? `Até ${metros} m neste turno` : `Até ${metros} m, para longe da ameaça`} pa={null} onClick={onMover} data-testid="combate-caido-mover" />}
        {nivel(e, "morrendo") > 0 && !nivel(e, "inconsciente") && arsenal && <Linha icone={<VenetianMask size={18} strokeWidth={1.7} aria-hidden="true" />} nome="Fingir-se de morto" sub="Contra a Percepção de quem pode ver" pa={null} onClick={() => setFingindo(true)} data-testid="combate-caido-fingir" />}
        {onUsarMarcador && <Linha icone={<HeartCrack size={18} strokeWidth={1.7} aria-hidden="true" />} nome="Usar o Marcador de Colapso" sub={`3 segmentos, com testes de ${e.queda ? atributo(e.queda) : "Corpo"}`} pa={null} onClick={onUsarMarcador} />}
      </div>
    </Moldura>
  );
}
