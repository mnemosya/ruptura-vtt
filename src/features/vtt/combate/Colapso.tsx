"use client";

/** Quem caiu: o marcador, o fim da rodada e o menu de quem está em Colapso. */

import { HeartCrack } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import { Linha } from "./Cartao";
import { Moldura } from "./CartaoDeAcao";
import { type EstadoDoCorpo, type Queda, type ResultadoDoFim, dadoDoFim, emColapso, minimoDoColapso, nomeSemSentidos, pendenteNoFim, testaNoFim, ultimoTeste } from "./estado";
import { BotaoDeRolar } from "./mao";
import type { EstadoTrilha, Participante } from "./modelo";
import { Retrato, corDoLado, estiloVar } from "./pecas";
import { useLugarDaFaixa } from "./useLugarDaFaixa";

/** Os três segmentos: vermelhos, ou cinza com o marcador parado. */
export const segmentos = (q: Queda) => [0, 1, 2].map((i) => (i >= q.seg ? "v" : q.estavel ? "e" : ""));
export const Segmentos = ({ q }: { q: Queda }) => <span className="sgc" aria-label={`${q.seg} de 3`}>{segmentos(q).map((c, i) => <i key={i} className={c || undefined} />)}</span>;
const atributo = (q: Queda) => (q.dim === "mente" ? "Mente" : "Corpo");
export const nomeDaQueda = (e: EstadoDoCorpo) => (e.queda?.fim === "morte" ? "Morte" : e.queda?.fim === "coma" ? "Coma" : e.queda?.marcador ? "Em Colapso" : nomeSemSentidos(e));
export const estaForaDeAcao = (e: EstadoDoCorpo) => !!e.queda || !!e.cond.inconsciente;
const bonus = (n: number) => (n < 0 ? `–${-n}` : `+${n}`);

/** No lugar das ações, na barra de quem caiu. */
export function EstadoNaBarra({ e }: { e: EstadoDoCorpo }) {
  const q = e.queda;
  const texto = q?.fim ? null : q?.marcador ? (q.estavel ? "Marcador parado pelo Kit de Estabilização" : `Teste de ${atributo(q)} no fim da rodada`) : "Sem ações nem Reações";
  return (
    <div className="rec cai" data-testid="combate-caido">
      {q?.marcador && !q.fim && <Segmentos q={q} />}
      <span className="cdt"><b>{nomeDaQueda(e)}</b>{texto && <small>{texto}</small>}</span>
    </div>
  );
}

/** A linha do marcador no cartão de recursos; clicar num segmento acerta à mão. */
export function MarcadorNoCartao({ q, onMudar }: { q: Queda; onMudar?: (seg: number) => void }) {
  if (!q.marcador || q.fim) return null;
  return (
    <span className={q.estavel ? "clp pk" : "clp"} data-testid="combate-marcador">
      <b>Colapso</b>
      <span className="sgc">{[1, 2, 3].map((n) => <button key={n} type="button" className={`u ${n <= q.seg ? "sg1" : "sg0"}`} disabled={!onMudar} aria-label={`Marcador em ${n === q.seg ? n - 1 : n} de 3`} onClick={() => onMudar?.(n === q.seg ? n - 1 : n)}><i /></button>)}</span>
      <em>{q.estavel ? "Parado" : q.seg >= 3 ? "só 10 no dado" : `${minimoDoColapso(q)}+ no dado`}</em>
    </span>
  );
}

const Rosto = ({ p, token }: { p: Participante; token: TokenApresentacao | undefined }) => <span className="ps" style={estiloVar({ "--k": corDoLado(p.lado) })}><Retrato token={token} lado={p.lado} /></span>;

export function FimDaRodada({ trilha, tokens, narrador, ocupada, podeRolar, onTestar, onResolver, onPassar }: {
  trilha: EstadoTrilha; tokens: ReadonlyMap<string, TokenApresentacao>; narrador: boolean; ocupada: boolean; podeRolar: (id: string) => boolean;
  onTestar: (p: Participante, forca: number) => void; onResolver: () => void; onPassar: () => void;
}) {
  const lugar = useLugarDaFaixa(), { fim, rodada } = trilha;
  const falta = fim ? pendenteNoFim(trilha.participantes, rodada, fim) : null;
  const quem = (id: string) => trilha.participantes.find((p) => p.id === id);
  const efeitos: { id: string; slug: string; nivel: number; r: ResultadoDoFim | null }[] = [...(fim ?? []).map((r) => ({ ...r, r })), ...(falta?.efeitos ?? []).map((x) => ({ ...x, r: null }))];
  const caidos = trilha.participantes.filter((p) => { const q = p.estado.queda; return !!q && q.marcador && (ultimoTeste(q) || (!!fim && (testaNoFim(q, rodada) || q.teste?.rodada === rodada))); });
  if (!fim && !caidos.length) return null;
  return (
    <div {...lugar} className="fa" role="dialog" aria-label={fim ? "Fim da rodada" : "Último teste"} style={{ ...lugar.style, width: 720 }} data-testid="combate-fim">
      <div className="jb"><div className="ji fr">
        <div className="cb2">
          <span className="jtit" style={{ flex: 1 }}>{fim ? `Fim da rodada ${rodada}` : "Colapso"}</span>
          {fim && narrador && (
            <button type="button" className="u prim" style={{ width: "auto", minHeight: 42, padding: "0 22px" }} disabled={ocupada} onClick={falta!.efeitos.length ? onResolver : onPassar} data-testid="combate-fim-botao">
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
        {caidos.map((p) => {
          const q = p.estado.queda!, ultimo = ultimoTeste(q), pede = ultimo || (!!fim && testaNoFim(q, rodada)), t = q.teste, seu = podeRolar(p.id);
          return (
            <div key={p.id} className="lnf clr" data-testid={`combate-colapso-${p.id}`}>
              <Rosto p={p} token={tokens.get(p.id)} /><b>{p.nome}</b><Segmentos q={q} />
              <span className="e">{pede ? (ultimo ? "Último teste · 10 no dado" : `Teste de Colapso · ${atributo(q)} ${bonus(q.bonus)}`) : t?.passou ? "Resiste mais uma rodada" : q.fim ? nomeDaQueda(p.estado) : "O marcador avança 1"}</span>
              {!pede && t && <span className={t.passou ? "r t g" : "r t"}>{t.total}</span>}
              {pede && seu && emColapso(q) && (
                <BotaoDeRolar className="u opc t" disabled={ocupada} mao={{ tokenId: p.id, dados: [{ lados: 10, cor: "#ff5f74" }] }} onRolar={(f) => onTestar(p, f)} data-testid="combate-colapso-rolar">
                  {narrador ? `Rolar por ${p.nome}` : "Rolar"}<em>{ultimo ? "10" : `${minimoDoColapso(q)}+`}</em><small>no dado</small>
                </BotaoDeRolar>
              )}
            </div>
          );
        })}
      </div></div>
    </div>
  );
}

/** O menu de quem caiu, aberto no próprio token. */
export function CartaoDoCaido({ ancora, folga, nome, e, onUsarMarcador, onFechar }: {
  ancora: { x: number; y: number }; folga: number; nome: string; e: EstadoDoCorpo; /** Só o narrador, num PN sem marcador. */ onUsarMarcador?: () => void; onFechar: (direito?: boolean) => void;
}) {
  return (
    <Moldura ancora={ancora} folga={folga} abaixo tipo="vc" titulo={nome} sub={nomeDaQueda(e)} onFechar={onFechar}>
      {onUsarMarcador && <div className="ls"><Linha icone={<HeartCrack size={18} strokeWidth={1.7} aria-hidden="true" />} nome="Usar o Marcador de Colapso" sub={`3 segmentos, com testes de ${e.queda ? atributo(e.queda) : "Corpo"}`} pa={null} onClick={onUsarMarcador} /></div>}
    </Moldura>
  );
}
