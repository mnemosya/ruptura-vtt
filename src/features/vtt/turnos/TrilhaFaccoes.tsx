"use client";

import { Check, X } from "lucide-react";
import { CONDICOES, type CondicaoSlug } from "../dados/cenaDemo";
import { useDicaPortal } from "../painel/ui/DicaPortal";
import { SeloDaRedeNoRetrato } from "../shell/trama/pecas";

/**
 * Trilha de turnos — direção visual "Facções em confronto".
 *
 * O QUE MUDA EM RELAÇÃO AO DOCK ANTERIOR (e por quê):
 *
 * O desenho antigo era um painel largo no RODAPÉ do palco, com dois
 * grupos (Rápidos/Lentos) de cards horizontais. Ele resolvia a leitura
 * "em que janela cada um declarou", mas custava uma faixa inteira do
 * mapa e empurrava a leitura de ELEGIBILIDADE (quem pode agir agora,
 * que é o que `_turnos/modelo.ts` existe pra dizer) pra dentro de
 * cards pequenos, longe do token correspondente.
 *
 * Aqui a mesma informação vira TRÊS superfícies estreitas, todas
 * encostadas nas bordas do palco:
 *
 *  · Um núcleo compacto no topo — rodada, janela em resolução, teto de
 *    PA da janela, facção da vez e estado da ativação. É o único lugar
 *    que responde "onde estamos na rodada".
 *  · Um trilho à ESQUERDA com os personagens dos jogadores.
 *  · Um trilho à DIREITA com os do narrador.
 *
 * Só a facção que PODE agir agora recebe realce (`data-ativa`). Isso é
 * derivado do modelo, nunca de um estado paralelo: com alguém agindo,
 * a facção ativa é a dele; sem ninguém agindo, é a que tem alguém em
 * `elegiveisAgora` — o que já embute alternância (regras 2 e 3),
 * emboscada (regra 6) e "o outro lado acabou, este segue em sequência".
 *
 * NENHUM banner/rodapé/modal de confirmação: a ação de assumir turno
 * fica ao lado do retrato de quem pode agir, e a resolução (gastar PA/
 * passar) abre DENTRO do slot de quem está agindo. Um aviso central
 * de "seu lado pode agir" repetiria o núcleo do topo e comeria mapa.
 *
 * A DECLARAÇÃO continua existindo (é regra — ver `declarar` no modelo,
 * e a elegibilidade recusa quem não declarou): virou um par de botões
 * minúsculos R/L no próprio slot, em vez do menu "+ Declarar" e do
 * arrasto entre grupos. Mesma transição do modelo, mesmo travamento
 * (quem já resolveu a rodada não pode redeclarar).
 *
 * Este arquivo não decide NADA de regra: toda pergunta ("pode agir?",
 * "qual o teto de PA?", "quem é a vez?", "dá pra encerrar a janela?")
 * é delegada a `_turnos/modelo.ts`.
 */

import {
  type EstadoTrilha, type Janela, type Lado, type Participante,
  PISO_PA, ROTULO_LADO, TETO_PA,
  elegibilidade, elegiveisAgora, ladoDaVez, paRestante, podeEncerrarJanela,
  sugestaoDesempate, tetoPaAgora,
} from "./modelo";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { NucleoRodada } from "./NucleoRodada";

export interface TrilhaFaccoesProps {
  trilha: EstadoTrilha;
  ehNarrador: boolean;
  tokenPorId: Map<string, TokenApresentacao>;
  /** Quem está em Sessão na Trama. */
  naTrama?: ReadonlySet<string>;
  /** Token selecionado no mapa — o retrato correspondente fica marcado. */
  selecionadoId: string | null;
  /**
   * Quem pode agir/declarar por este participante (id = id do token).
   * Narrador: qualquer um. Jogador: só os personagens que ELE controla
   * (`character_controllers`) — a mesma regra de mover o token no mapa.
   */
  podeComandar: (id: string) => boolean;
  onDeclarar: (id: string, janela: Janela) => void;
  onAssumir: (id: string) => void;
  onConcluir: (pa: number) => void;
  onCancelar: () => void;
  onEncerrar: (id: string) => void;
  onAvancarJanela: () => void;
  onProximaRodada: () => void;
  /** Clique no retrato: seleciona e centraliza o token — nunca inicia turno. */
  onFocar: (id: string) => void;
}

/**
 * Situação de leitura de um participante. É uma projeção da
 * elegibilidade do modelo pra UMA palavra — o que decide realce,
 * atenuação e ordem. "aguardando" é deliberadamente diferente de
 * "agiu": quem espera a alternância continua legível, quem já resolveu
 * fica atenuado.
 */
type Situacao = "agindo" | "apto" | "aguardando" | "agiu" | "fora";

const ORDEM_SITUACAO: Record<Situacao, number> = { agindo: 0, apto: 1, aguardando: 2, agiu: 3, fora: 4 };

const GLIFO_CONDICAO: Record<string, { glifo: string; cor: string }> = {
  sangrando: { glifo: "◆", cor: "#ff6b7d" },
  lento: { glifo: "≈", cor: "#f5a200" },
  caido: { glifo: "▼", cor: "#ff6b7d" },
};

function IndicadorCondicao({ condicao, lado }: { condicao: string; lado: Participante["lado"] }) {
  const { glifo, cor } = GLIFO_CONDICAO[condicao] ?? { glifo: condicao.slice(0, 1).toUpperCase(), cor: "#ff6b7d" };
  const rotulo = CONDICOES[condicao as CondicaoSlug]?.rotulo ?? condicao;
  const { alvo, dica } = useDicaPortal(rotulo, { lado: lado === "pj" ? "direita" : "acima" });
  return <span {...alvo} style={{ color: cor, borderColor: cor }}>{glifo}{dica}</span>;
}

function situacaoDe(p: Participante, trilha: EstadoTrilha): Situacao {
  if (trilha.agindoId === p.id) return "agindo";
  const el = elegibilidade(p, trilha, { acaoDireta: true });
  if (el.apto) return "apto";
  // Barrado SÓ pela alternância é espera, não conclusão — vale mesmo
  // pra quem já agiu numa janela anterior e volta de fragmentação.
  // Atenuar aqui diria "acabou pra ele" sobre quem age daqui a pouco.
  // (`elegibilidade` já testa "já agiu nesta janela" ANTES da
  // alternância, então quem realmente terminou nunca cai neste ramo.)
  if (el.motivo?.tipo === "aguarda_alternancia") return "aguardando";
  if (p.agiuEm.length > 0) return "agiu";
  if (p.incapaz || p.encerrou) return "fora";
  return "aguardando";
}

/**
 * Ordem dentro do trilho: primeiro por situação (quem pode agir sobe),
 * e DENTRO da mesma situação pela sugestão de desempate do livro
 * (maior Reflexos primeiro). `sort` é estável, então aplicar o
 * desempate antes e a situação depois preserva os dois critérios.
 */
function ordenarTrilho(participantes: Participante[], trilha: EstadoTrilha): Participante[] {
  return sugestaoDesempate(participantes)
    .sort((a, b) => ORDEM_SITUACAO[situacaoDe(a, trilha)] - ORDEM_SITUACAO[situacaoDe(b, trilha)]);
}

/**
 * Rótulo dos botões de declaração.
 *
 * "R"/"L" eram opacos: a inicial não diz o que a janela É, e o custo em
 * PA — que é a informação com a qual o jogador decide — ficava só no
 * `title`. Aqui o botão mostra só o TETO (`≤2`, `3+`): o número é a
 * regra, e não precisa da palavra inteira ocupando o trilho. O texto completo continua no
 * `title`/`aria-label`, que é onde ele não custa largura.
 *
 * Os números vêm de `TETO_PA`/`PISO_PA`, não de literais — se a regra
 * mudar, o botão muda junto.
 */
const DECLARACAO: Record<Janela, { teto: string; descricao: string }> = {
  rapidos: {
    teto: `≤${TETO_PA.rapidos}`,
    descricao: `Declarar turno rápido — ações de até ${TETO_PA.rapidos} PA`,
  },
  lentos: {
    teto: `${PISO_PA.lentos}+`,
    descricao: `Declarar turno lento — ações de ${PISO_PA.lentos} PA ou mais`,
  },
};

export function TrilhaFaccoes(props: TrilhaFaccoesProps) {
  const { trilha, tokenPorId, selecionadoId, ehNarrador } = props;
  if (trilha.participantes.length === 0) return null;

  const agindo = trilha.participantes.find((p) => p.id === trilha.agindoId) ?? null;
  const vez = ladoDaVez(trilha);
  const aptos = elegiveisAgora(trilha);
  const janelaAcabou = podeEncerrarJanela(trilha);

  /**
   * Facção realçada. Com alguém agindo é a dele (a ativação em curso
   * é o fato mais forte da tela); sem ninguém agindo, é toda facção
   * que tenha alguém elegível — que já é a resposta do modelo pra
   * alternância, emboscada e lado único restante.
   */
  const faccaoAtiva = (lado: Lado) => (agindo ? agindo.lado === lado : aptos.some((p) => p.lado === lado));


  return (
    <>
      <NucleoRodada
        trilha={trilha}
        agindo={agindo}
        vez={vez}
        janelaAcabou={janelaAcabou}
        onAvancarJanela={props.onAvancarJanela}
        onProximaRodada={props.onProximaRodada}
        podeConduzir={ehNarrador}
      />

      {(["pj", "pn"] as Lado[]).map((lado) => (
        <Faccao
          key={lado}
          lado={lado}
          ativa={faccaoAtiva(lado)}
          prontos={aptos.filter((p) => p.lado === lado).length}
          participantes={ordenarTrilho(trilha.participantes.filter((p) => p.lado === lado), trilha)}
          trilha={trilha}
          tokenPorId={tokenPorId}
          selecionadoId={selecionadoId}
          naTrama={props.naTrama}
          ehNarrador={ehNarrador}
          podeComandar={props.podeComandar}
          agindo={agindo}
          onDeclarar={props.onDeclarar}
          onAssumir={props.onAssumir}
          onConcluir={props.onConcluir}
          onCancelar={props.onCancelar}
          onEncerrar={props.onEncerrar}
          onFocar={props.onFocar}
        />
      ))}
    </>
  );
}

function Faccao({
  lado, ativa, prontos, participantes, trilha, tokenPorId, selecionadoId, naTrama, ehNarrador, podeComandar, agindo,
  onDeclarar, onAssumir, onConcluir, onCancelar, onEncerrar, onFocar,
}: {
  lado: Lado; ativa: boolean; prontos: number; participantes: Participante[];
  trilha: EstadoTrilha; tokenPorId: Map<string, TokenApresentacao>; selecionadoId: string | null; naTrama?: ReadonlySet<string>;
  ehNarrador: boolean; podeComandar: (id: string) => boolean; agindo: Participante | null;
  onDeclarar: (id: string, j: Janela) => void; onAssumir: (id: string) => void;
  onConcluir: (pa: number) => void; onCancelar: () => void; onEncerrar: (id: string) => void; onFocar: (id: string) => void;
}) {
  return (
    <aside className={`rv-faccao rv-faccao--${lado}`} data-ativa={ativa} aria-label={`${ROTULO_LADO[lado]} — ativação`}>
      <header className="rv-faccao-cab">
        <span className="rv-faccao-nome">{lado === "pj" ? "◆ PJ" : "PN ◆"}</span>
        {ativa && <span className="rv-faccao-vez">A VEZ</span>}
        <span className="rv-faccao-conta" aria-label={`${prontos} prontos nesta janela`}>{prontos}</span>
      </header>
      <span className="rv-faccao-espinha" aria-hidden="true" />
      <ul className="rv-faccao-lista">
        {participantes.map((p) => (
          <Ator
            key={p.id}
            p={p}
            token={tokenPorId.get(p.id)}
            trilha={trilha}
            selecionado={selecionadoId === p.id}
            naTrama={!!naTrama?.has(p.id)}
            podeComandar={ehNarrador || podeComandar(p.id)}
            outroAgindo={agindo !== null && agindo.id !== p.id ? agindo : null}
            onDeclarar={onDeclarar}
            onAssumir={onAssumir}
            onConcluir={onConcluir}
            onCancelar={onCancelar}
            onEncerrar={onEncerrar}
            onFocar={onFocar}
          />
        ))}
        {participantes.length === 0 && <li className="rv-faccao-vazio">Sem personagens</li>}
      </ul>
    </aside>
  );
}

function Ator({
  p, token, trilha, selecionado, naTrama, podeComandar, outroAgindo,
  onDeclarar, onAssumir, onConcluir, onCancelar, onEncerrar, onFocar,
}: {
  p: Participante; token: TokenApresentacao | undefined; trilha: EstadoTrilha;
  selecionado: boolean; naTrama: boolean; podeComandar: boolean; outroAgindo: Participante | null;
  onDeclarar: (id: string, j: Janela) => void; onAssumir: (id: string) => void;
  onConcluir: (pa: number) => void; onCancelar: () => void; onEncerrar: (id: string) => void; onFocar: (id: string) => void;
}) {
  const el = elegibilidade(p, trilha, { acaoDireta: true });
  const situacao = situacaoDe(p, trilha);
  const restante = paRestante(p);
  // Espelha o travamento de `declarar` no modelo — quem já resolveu a
  // rodada (e não está voltando de fragmentação) tem declaração
  // consumada, e o botão precisa DIZER isso em vez de virar no-op.
  const declaracaoTravada = (p.agiuEm.length > 0 && p.fragmentouEm === null) || !!p.incapaz || p.encerrou;
  const resolvido = situacao === "agiu" || situacao === "fora";
  const jaAgiuNaJanela = p.agiuEm.includes(trilha.janela) && p.fragmentouEm !== trilha.janela;

  const percentual = (valor: number | null | undefined, maximo: number | null | undefined) =>
    valor == null || !maximo || maximo <= 0 ? null : `${Math.min(100, Math.max(0, valor / maximo * 100))}%`;
  const pv = podeComandar || token?.pvPublico !== false ? percentual(token?.pv, token?.pvMax) : null;
  const pe = podeComandar || token?.pePublico !== false ? percentual(token?.pe, token?.peMax) : null;
  const corPv = token?.pv != null && token.pvMax && token.pv / token.pvMax <= .35 ? "#ff6b7d" : "#22d3aa";

  return (
    <li
      className="rv-ator"
      data-lado={p.lado}
      data-situacao={situacao}
      data-sel={selecionado}
      data-frag={p.fragmentouEm !== null}
    >
      {/* Caixa do retrato: âncora do "×" de cancelar o Agir, que não pode
          ser filho do retrato (botão dentro de botão é HTML inválido). */}
      <div className="rv-ator-retrato-caixa">
        <button
          type="button"
          className="rv-ator-retrato"
          data-vertente={token?.vertente ?? "nenhuma"}
          aria-pressed={selecionado}
          aria-label={`${p.nome} — selecionar e centralizar no mapa`}
          onClick={() => onFocar(p.id)}
        >
          {token?.retrato ? <img src={token.retrato} alt="" /> : <span className="rv-ator-sigla">{token?.sigla ?? p.nome.slice(0, 2).toUpperCase()}</span>}
          <span className="rv-ator-retrato-sombra" aria-hidden="true" />
          {token?.condicoes && token.condicoes.length > 0 && <span className="rv-ator-condicoes" aria-label={`Condições: ${token.condicoes.join(", ")}`}>
            {token.condicoes.slice(0, 2).map((condicao) => {
              return <IndicadorCondicao key={condicao} condicao={condicao} lado={p.lado} />;
            })}
          </span>}
          {naTrama && <SeloDaRedeNoRetrato />}
          <span className="rv-ator-pa">{restante}/{p.paTotal}</span>
          {(pv !== null || pe !== null) && <span className="rv-ator-vitais" aria-hidden="true">
            {pv !== null && <span className="rv-ator-vital"><span style={{ width: pv, background: corPv }} /></span>}
            {pe !== null && <span className="rv-ator-vital rv-ator-vital--pe"><span style={{ width: pe }} /></span>}
          </span>}
          {/* PA fragmentado: badge pequeno no retrato, com o que sobrou
              pra gastar no retorno (regra 5). Só existe quando fragmentou
              de verdade — nunca um contador genérico de PA. */}
          {p.fragmentouEm !== null && restante > 0 && (
            <span className="rv-ator-frag" aria-label={`Fragmentou nos turnos ${p.fragmentouEm === "rapidos" ? "rápidos" : "lentos"} — restam ${restante} PA`}>
              {restante}
            </span>
          )}
          {situacao === "fora" ? (
            <span className="rv-ator-marca" aria-hidden="true"><X size={11} strokeWidth={2.5} /></span>
          ) : jaAgiuNaJanela && situacao !== "agindo" ? (
            <span className="rv-ator-marca" aria-hidden="true"><Check size={11} strokeWidth={2.5} /></span>
          ) : null}
        </button>
        {/* Cancelar o Agir é de quem comanda o personagem — o mesmo
            critério dos botões de ação ao lado. */}
        {situacao === "agindo" && podeComandar && (
          <button type="button" className="rv-ator-cancelar" onClick={onCancelar} aria-label="Cancelar o Agir">
            <X size={11} strokeWidth={2.5} />
          </button>
        )}
      </div>

      {/* Sem comando sobre o personagem, não há ações — nem desabilitadas.
          O retrato continua (dá pra ver a ordem e focar no mapa); os
          botões só existem pra quem pode apertá-los. */}
      {podeComandar && <div className="rv-ator-acoes">
        {situacao === "agindo" ? (
          <Resolucao
            paDoTurno={Math.max(1, tetoPaAgora(p, trilha.janela) === Infinity ? restante : tetoPaAgora(p, trilha.janela))}
            onConcluir={onConcluir}
            onPassar={() => onEncerrar(p.id)}
          />
        ) : situacao !== "fora" ? (
          /* Fica mesmo depois de agir: a mesa pode fazer o personagem
             agir de novo (`elegibilidade` com `acaoDireta`). */
          <button
            type="button"
            className="rv-ator-agir"
            disabled={!el.apto || outroAgindo !== null}
            onClick={() => onAssumir(p.id)}
          >
            Agir
          </button>
        ) : null}

        {/* Quem já está agindo já está NA janela — declarar não se aplica. */}
        {!resolvido && situacao !== "agindo" && (
          <div className="rv-ator-declara" role="group" aria-label={`Janela declarada por ${p.nome}`}>
            {(["rapidos", "lentos"] as Janela[]).map((j) => (
              <BotaoDeclarar
                key={j}
                janela={j}
                ativo={p.declaracao === j}
                desabilitado={declaracaoTravada}
                onDeclarar={() => onDeclarar(p.id, j)}
              />
            ))}
          </div>
        )}
      </div>}

    </li>
  );
}

/**
 * Resolução da ativação aberta — mora DENTRO do slot de quem está
 * agindo, nunca num rodapé flutuante.
 *
 * NÃO há escolha de quantos PA gastar. O PA da trilha ainda é a
 * constante `PA_PADRAO_TRILHA` (ver `VttClient.tsx`: a trilha nunca
 * teve PA de ficha), então um seletor de 1..N pediria uma decisão sobre
 * um número inventado — e, pior, `concluirTurno` INFERE fragmentação de
 * "sobrou PA podendo gastar mais": um clique num número menor marcaria
 * uma fragmentação que nenhuma regra da mesa autorizou.
 *
 * Concluir gasta o TETO da janela. É o único valor que nunca fabrica
 * fragmentação. `modelo.ts` continua implementando a regra 5 inteira
 * (teto preso à janela de origem, retorno nos Lentos, badge no
 * retrato) — ela volta a ser alcançável assim que o PA vier de ficha,
 * sem mudar nada aqui além de voltar a oferecer a escolha.
 */
function Resolucao({ paDoTurno, onConcluir, onPassar }: { paDoTurno: number; onConcluir: (pa: number) => void; onPassar: () => void }) {
  return (
    <div className="rv-ator-resolucao">
      {/* Mesma ação de conclusão, com rótulo compacto para o trilho. */}
      <button type="button" className="rv-ator-agir" onClick={() => onConcluir(paDoTurno)}>OK</button>
      <button type="button" className="rv-ator-passar" onClick={onPassar}>Passar</button>
    </div>
  );
}

function BotaoDeclarar({
  janela, ativo, desabilitado, onDeclarar,
}: {
  janela: Janela; ativo: boolean; desabilitado: boolean; onDeclarar: () => void;
}) {
  const d = DECLARACAO[janela];
  return (
      <button
        type="button"
        data-janela={janela}
        aria-pressed={ativo}
        disabled={desabilitado}
        aria-label={d.descricao}
        onClick={onDeclarar}
      >
        {d.teto}
      </button>
  );
}
