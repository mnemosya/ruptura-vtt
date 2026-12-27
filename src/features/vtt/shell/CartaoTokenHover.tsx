"use client";

/**
 * CARTÃO DE HOVER do token — o que substituiu o HUD de token selecionado.
 *
 * O HUD antigo era uma faixa fixa ocupando a base do palco com retrato,
 * recursos, condições, PA, reações e defesa. A premissa dele era que a
 * mesa vive no mapa; na prática o jogador mantém a FICHA aberta durante
 * o combate, e aí o HUD deixava de informar e passava a atrapalhar —
 * tapava mapa o tempo inteiro pra repetir o que já estava na tela ao
 * lado.
 *
 * Este cartão inverte a premissa: nada ocupa espaço permanente, e a
 * informação aparece onde o olho já está — em cima do token — depois de
 * uma parada deliberada do ponteiro. Só o essencial pra decidir no
 * mapa: quem é, e como estão PV/PE/Mana.
 *
 * TRÊS ESTADOS, e quem decide é o SERVIDOR, não esta tela
 * (`projectHud`, em `_acoes/hudActions.ts`):
 *
 *   • sem permissão nenhuma — a projeção não traz recurso algum
 *     (nenhum está público pra quem olha): só o NOME. Um cartão que
 *     mostrasse barras vazias, ou um "sem permissão", contaria sobre o
 *     token justamente o que a mesa escolheu não contar;
 *   • pode ver, não pode editar — barras e números, sem os pips e sem
 *     o clique que abre o campo;
 *   • controla — tudo, com ±1 e edição.
 *
 * As REGRAS DE EDIÇÃO são as mesmas da ficha, não uma segunda
 * implementação: `ResourceValueCard` (clique no valor → campo) com
 * `parseResourceEdit` por baixo, onde "-5" tira 5 do atual, "+3"
 * soma 3 e "7" fixa em 7, sempre preso entre 0 e o máximo. Os pips
 * ±1 e a persistência usam as MESMAS ações do HUD antigo
 * (`readSelectedTokenHudAction`/`mutateSelectedTokenHudAction`), então
 * autorização, visibilidade por recurso e histórico continuam valendo
 * exatamente como valiam.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { HudResourceId, SelectedTokenHudData } from "@/lib/vtt/hudTypes";
import { mutateSelectedTokenHudAction } from "../acoes/hudActions";
import type { LadoToken } from "../dominio/tokenApresentacao";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import type { MarcaVisibilidade } from "@/lib/vtt/visibilidade";
import { LinhaRecurso } from "./LinhaRecurso";
import { usePosicaoDoCartao } from "./usePosicaoDoCartao";
import { MetadeDosPvNoCartao, VisibilidadeNoCartao } from "./VisibilidadeToken";

/** Ordem e identidade visual de cada linha — a mesma do Figma, e os acentos são os do chassi do VTT. */
const RECURSOS: { id: HudResourceId; rotulo: string }[] = [
  { id: "pv", rotulo: "PV" },
  { id: "pe", rotulo: "PE" },
  { id: "mana", rotulo: "Mana" },
];

export interface PropsCartaoTokenHover {
  campaignId: string;
  tokenId: string;
  /**
   * Recursos já lidos pelo mapa — NUNCA nulo, e é isso que o tipo diz.
   * Quem busca é `VttClient`, no instante em que o ponteiro ENTRA no
   * token, e ele só monta este componente quando a resposta chegou.
   *
   * A obrigatoriedade é a regra escrita como tipo: o cartão de "só o
   * nome" é um estado REAL (o de quem não tem permissão nenhuma), e
   * mostrá-lo enquanto a leitura está em voo diria a quem TEM permissão
   * que ela não tem, por um instante, antes de se corrigir.
   */
  dados: SelectedTokenHudData;
  /**
   * O LADO do token (PJ/PN/neutro) — etiqueta à direita do nome no
   * cabeçalho. Vem por PROP, e não pela projeção do HUD: `lado` já está
   * no token que o mapa desenha, e levá-lo pro DTO significaria mexer
   * na RPC de leitura pra transportar um dado que o cliente tem em
   * mãos. `neutro` não vira etiqueta — não há o que dizer.
   */
  lado?: LadoToken;
  /** Condições públicas já presentes na projeção do token do mapa. */
  condicoes?: CondicaoSlug[];
  /** Visibilidade marcada no token pelo narrador. */
  visibilidade?: MarcaVisibilidade[] | null;
  /** Presa do Assassino com metade dos PV máximos ou menos. */
  metade?: boolean;
  /** Uma escrita voltou do servidor — o mapa guarda o valor novo no cache dele. */
  onDadosAtualizados: (d: SelectedTokenHudData) => void;
  /** Retângulo do DISCO do token na tela, pra ancorar o cartão. */
  ancora: { x: number; y: number; width: number; height: number };
  /**
   * Só pro harness visual protegido em /dev — nunca usado pela mesa
   * real. Mesma prop de fixtura que o HUD antigo aceitava, e pelo
   * mesmo motivo: os três estados dependem de autorização de servidor,
   * e a galeria precisa mostrá-los sem forjar sessão nem chamar action.
   */
  dadosFixos?: SelectedTokenHudData;
}

export function CartaoTokenHover(p: PropsCartaoTokenHover) {
  const [dados, setDados] = useState<SelectedTokenHudData>(p.dadosFixos ?? p.dados);
  const [pendente, setPendente] = useState<Set<string>>(new Set());
  const [condicoesExpandidas, setCondicoesExpandidas] = useState(false);
  const dadosRef = useRef<SelectedTokenHudData | null>(null);
  const montado = useRef(true);
  // Uma escrita de cada vez, na ordem — mesma disciplina do HUD antigo:
  // dois cliques rápidos no mesmo pip são duas mutações sobre a MESMA
  // linha, e mandá-las em paralelo faz a segunda partir de um estado
  // que a primeira ainda vai mudar.
  const fila = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  useEffect(() => {
    const d = p.dadosFixos ?? p.dados;
    if (!d) return;
    dadosRef.current = d;
    setDados(d);
  }, [p.dados, p.dadosFixos]);

  const gravar = useCallback((recurso: HudResourceId, valor: number) => {
    const atual = dadosRef.current;
    if (!atual?.resources[recurso]) return;
    if (p.dadosFixos) {
      // Harness: mexe só no estado local, nunca fala com o servidor.
      const local = { ...atual, resources: { ...atual.resources, [recurso]: { ...atual.resources[recurso]!, atual: valor } } };
      dadosRef.current = local;
      setDados(local);
      return;
    }
    // Otimista: o número muda no clique, não no round-trip. Se o
    // servidor recusar, a resposta de releitura corrige.
    const otimista: SelectedTokenHudData = {
      ...atual,
      resources: { ...atual.resources, [recurso]: { ...atual.resources[recurso]!, atual: valor } },
    };
    dadosRef.current = otimista;
    setDados(otimista);
    setPendente((s) => new Set(s).add(recurso));

    fila.current = fila.current.catch(() => undefined).then(async () => {
      const r = await mutateSelectedTokenHudAction({
        campaignId: p.campaignId, tokenId: p.tokenId,
        mutation: { type: "resource", resource: recurso, value: valor },
      });
      if (!montado.current) return;
      if (r.ok && r.data) { dadosRef.current = r.data; setDados(r.data); p.onDadosAtualizados(r.data); }
      setPendente((s) => { const novo = new Set(s); novo.delete(recurso); return novo; });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.campaignId, p.tokenId, p.dadosFixos]);

  const { cartaoRef, estilo, setaX, setaLado } = usePosicaoDoCartao(
    p.ancora, ".rv-token-alca-rotacao-toque",
    JSON.stringify([dados, p.condicoes, p.visibilidade, p.metade, condicoesExpandidas]),
  );

  const nome = dados.name;
  const podeEditar = dados.canControl === true;
  const recursosVisiveis = RECURSOS.filter(({ id }) => dados.resources[id]);
  const condicoes = p.condicoes ?? [];
  const visibilidade = p.visibilidade ?? [];

  return (
    <div
      ref={cartaoRef}
      className="rv-cartao-token"
      style={estilo}
      role="dialog"
      aria-label={`Detalhes de ${nome}`}
      data-seta-lado={setaLado}
    >
      <span
        className="rv-cartao-token__seta"
        style={{ left: setaX }}
        aria-hidden="true"
      />
      {/* CABEÇALHO: nome à esquerda, lado à direita. O nome não é mais
          sozinho na linha — a etiqueta é o que diz de quem é o token
          sem precisar procurar a cor do disco no mapa. */}
      <div className="rv-cartao-token__cab" data-com-conteudo={(recursosVisiveis.length > 0 || condicoes.length > 0 || visibilidade.length > 0 || p.metade) || undefined}>
        <p className="rv-cartao-token__nome">{nome}</p>
        {(p.lado === "pj" || p.lado === "pn") && (
          <span className="rv-cartao-token__lado">{p.lado === "pj" ? "PJ" : "PN"}</span>
        )}
      </div>

      {recursosVisiveis.length > 0 && <div className="rv-cartao-token__recursos">
        {recursosVisiveis.map(({ id, rotulo }) => {
          const r = dados.resources[id]!;
          return (
            <LinhaRecurso
              key={id} id={id} rotulo={rotulo} atual={r.atual} max={r.max}
              ocupado={pendente.has(id)} podeEditar={podeEditar}
              onGravar={(valor) => gravar(id, valor)} testIdPrefix="cartao-token-res"
            />
          );
        })}
      </div>}

      {p.metade && <MetadeDosPvNoCartao />}
      {visibilidade.length > 0 && <VisibilidadeNoCartao marcas={visibilidade} />}

      {condicoes.length > 0 && (
        <section className="rv-cartao-token__condicoes" aria-label="Condições" data-expandida={condicoesExpandidas || undefined}>
          <button
            type="button"
            className="rv-cartao-token__secao-cab"
            aria-expanded={condicoesExpandidas}
            aria-controls={`condicoes-token-${p.tokenId}`}
            onClick={() => setCondicoesExpandidas((aberta) => !aberta)}
          >
            <span>Condições</span>
            <span className="rv-cartao-token__secao-meta">
              <span>{condicoes.length}</span>
              <svg viewBox="0 0 10 10" aria-hidden="true"><path d="m2.5 3.5 2.5 2.5 2.5-2.5" /></svg>
            </span>
          </button>
          {condicoesExpandidas && (
            <div className="rv-cartao-token__condicoes-lista" id={`condicoes-token-${p.tokenId}`}>
              {condicoes.map((condicao) => (
                <div className="rv-cartao-token__condicao" key={condicao}>
                  <span className="rv-cartao-token__condicao-icone" aria-hidden="true">
                    {CONDICOES[condicao].glifo}
                  </span>
                  <span>{CONDICOES[condicao].rotulo}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
