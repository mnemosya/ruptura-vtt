"use client";

/**
 * Ferramenta Ambiente: chuva, tempestade arcana e nevoeiro iridescente ligam e
 * desligam sozinhos; o nome de cada um abre os controles dele. Fumaça e névoa
 * espessa se desenham com a faixa de Áreas, que entra em `children`.
 * Visual da prancheta "Ferramenta Ambiente" (`ambiente.css`).
 */

import { useEffect, type ReactNode } from "react";
import { ChevronUp, Umbrella } from "lucide-react";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
import { ALCANCE_NO_NEVOEIRO, PENALIDADE_NO_NEVOEIRO, TIPOS_EFEITO, type ClimaDaCena, type TipoEfeito } from "../../dominio/atmosfera";
import { ICONE_EFEITO, NOME_EFEITO } from "../areas/BarraDoEfeito";
import "./ambiente.css";

type Clima = "chuva" | "tempestade" | "nevoeiro";
/** O que está aberto acima da faixa: os controles de um clima ou a escolha das salas cobertas. */
export type PainelDoAmbiente = Clima | "cobertas";

const CLIMAS: readonly { id: Clima; nome: string }[] = [
  { id: "chuva", nome: "Chuva" }, { id: "tempestade", nome: "Tempestade arcana" }, { id: "nevoeiro", nome: "Nevoeiro iridescente" },
];
const CHUVA = ["Leve", "Moderada", "Forte", "Tempestade"], POCAS = ["Raras", "Poucas", "Várias", "Muitas"], DENSIDADE = ["Leve", "Moderada", "Densa"];
const VENTO = ["Calmo", "Fraco", "Moderado", "Forte", "Violento"];
/** Tempestade arcana, livro 1.5 (Perigos e Ambientes): teste de Corpo + Vigor. */
const ARCANA = [
  { nome: "Baixa", cd: 9, cada: "1 hora" }, { nome: "Moderada", cd: 10, cada: "10 minutos" }, { nome: "Alta", cd: 11, cada: "1 minuto" },
  { nome: "Crise ambiental", cd: 13, cada: "1 rodada" }, { nome: "Colapso ambiental", cd: 15, cada: "1 rodada" },
];

export function Graus({ rotulo, nomes, valor, aoMudar }: { rotulo: string; nomes: readonly string[]; valor: number; aoMudar: (v: number) => void }) {
  const max = nomes.length - 1;
  return (
    <div className="rv-graus" data-graus={nomes.length}>
      <span className="rv-graus__trilho"><i style={{ width: `${valor / max * 100}%` }} /></span>
      {nomes.map((n, i) => <span key={n} className={i <= valor ? "rv-graus__ponto is-on" : "rv-graus__ponto"} style={{ left: `${i / max * 100}%` }} />)}
      <input type="range" min={0} max={max} step={1} value={valor} aria-label={rotulo} aria-valuetext={nomes[valor]} onChange={(e) => aoMudar(Number(e.target.value))} />
    </div>
  );
}
function Controle({ nome, rotulo, nomes, valor, regra, largura, aoMudar }: {
  nome: string; rotulo: string; nomes: readonly string[]; valor: number;
  /** O que a regra diz neste grau. */
  regra?: string;
  /** Reserva o maior texto, para a barra não andar ao mudar o grau. */
  largura: number;
  aoMudar: (v: number) => void;
}) {
  return (
    <div className="rv-ambiente__grupo">
      <span className="rv-ambiente__rotulo">{nome}</span>
      <Graus rotulo={rotulo} nomes={nomes} valor={valor} aoMudar={aoMudar} />
      <span className="rv-ambiente__valor" style={{ minWidth: largura }}><b>{nomes[valor]}</b>{regra && <span>{regra}</span>}</span>
    </div>
  );
}

function Controles({ de, clima, aoMudar }: { de: Clima; clima: ClimaDaCena; aoMudar: (campos: Partial<ClimaDaCena>) => void }) {
  const barra = (titulo: string, grupos: ReactNode) => (
    <div className={`rv-ambiente__barra${de === "chuva" ? "" : " is-arcana"}${clima[de] ? "" : " is-off"}`} role="group" aria-label={`Controles: ${titulo}`} data-testid={`ambiente-controles-${de}`}>
      <div className="rv-ambiente__grupo rv-ambiente__titulo">{titulo}</div>
      {grupos}
    </div>
  );
  if (de === "chuva") return barra("Chuva", <>
    <Controle nome="Intensidade" rotulo="Intensidade da chuva" nomes={CHUVA} valor={clima.nivelDaChuva} largura={156} regra="Dano ígneo –1, elétrico +1" aoMudar={(nivelDaChuva) => aoMudar({ nivelDaChuva })} />
    <div className="rv-ambiente__grupo rv-ambiente__grupo--chave">
      <SwitchVtt quadrado rotulo="Poças" checked={clima.pocas} onChange={(pocas) => aoMudar({ pocas })} />
      {clima.pocas && <>
        <Graus rotulo="Quantidade de poças" nomes={POCAS} valor={clima.quantasPocas} aoMudar={(quantasPocas) => aoMudar({ quantasPocas })} />
        <b style={{ minWidth: 46 }}>{POCAS[clima.quantasPocas]}</b>
      </>}
    </div>
  </>);
  if (de === "tempestade") {
    const { cd, cada } = ARCANA[clima.nivelArcano];
    return barra("Tempestade", <>
      <Controle nome="Intensidade" rotulo="Intensidade da tempestade" nomes={ARCANA.map((a) => a.nome)} valor={clima.nivelArcano} largura={188} regra={`Corpo + Vigor CD ${cd}, a cada ${cada}`} aoMudar={(nivelArcano) => aoMudar({ nivelArcano })} />
      <Controle nome="Vento" rotulo="Vento" nomes={VENTO} valor={clima.vento} largura={62} aoMudar={(vento) => aoMudar({ vento })} />
      <div className="rv-ambiente__grupo rv-ambiente__grupo--chave"><SwitchVtt quadrado rotulo="Clarões" checked={clima.claroes} onChange={(claroes) => aoMudar({ claroes })} /></div>
    </>);
  }
  const d = clima.densidade, penalidade = PENALIDADE_NO_NEVOEIRO[d as 0 | 1 | 2];
  return barra("Nevoeiro", (
    <Controle nome="Densidade" rotulo="Densidade do nevoeiro" nomes={DENSIDADE} valor={d} largura={196}
      regra={`Enxerga ${ALCANCE_NO_NEVOEIRO[d as 0 | 1 | 2]} m${penalidade ? `, ataque à distância –${penalidade}` : ""}`} aoMudar={(densidade) => aoMudar({ densidade })} />
  ));
}

function Cobertas({ temSalas, aoConcluir }: { temSalas: boolean; aoConcluir: () => void }) {
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      aoConcluir();
    };
    window.addEventListener("keydown", ouvir, true);
    return () => window.removeEventListener("keydown", ouvir, true);
  }, [aoConcluir]);
  return (
    <div className="rv-ambiente__cobrir" role="group" aria-label="Áreas cobertas" data-testid="cobrir-salas">
      <span className="rv-ambiente__qual"><Umbrella size={16} strokeWidth={1.9} aria-hidden />Áreas cobertas</span>
      <i />
      <p>{temSalas ? "Clique numa sala para cobrir ou abrir." : "Nenhuma sala fechada nesta cena."}</p>
      <button type="button" className="botao botao--neutro botao--p" onClick={aoConcluir}>Concluir</button>
    </div>
  );
}

export function FerramentaAmbiente({ clima, aberto, pincel, temSalas, aoMudar, aoAbrir, aoPincel, children }: {
  clima: ClimaDaCena;
  aberto: PainelDoAmbiente | null;
  /** Fumaça ou névoa: o que se está desenhando ou ajustando. */
  pincel: TipoEfeito | null;
  temSalas: boolean;
  aoMudar: (campos: Partial<ClimaDaCena>) => void;
  aoAbrir: (painel: PainelDoAmbiente | null) => void;
  aoPincel: (tipo: TipoEfeito | null) => void;
  children?: ReactNode;
}) {
  const alternar = (painel: PainelDoAmbiente) => aoAbrir(aberto === painel ? null : painel);
  return (
    <section className="rv-ambiente" aria-label="Ferramenta Ambiente" data-testid="ferramenta-ambiente" onPointerDown={(e) => e.stopPropagation()}>
      {aberto === "cobertas" ? <Cobertas temSalas={temSalas} aoConcluir={() => aoAbrir(null)} />
        : aberto ? <Controles key={aberto} de={aberto} clima={clima} aoMudar={aoMudar} /> : children}
      <div className="rv-ambiente__faixa"><div className="rv-ambiente__linhas">
        <div>
        {CLIMAS.map(({ id, nome }) => (
          <span key={id} className={clima[id] ? "rv-ambiente__clima is-on" : "rv-ambiente__clima"}>
            <SwitchVtt nomeAcessivel={nome} checked={clima[id]} testId={`ambiente-ligar-${id}`} onChange={(ligado) => aoMudar({ [id]: ligado })} />
            <button type="button" aria-expanded={aberto === id} aria-label={`Controles: ${nome}`} data-testid={`ambiente-abrir-${id}`} onClick={() => alternar(id)}>
              {nome}<ChevronUp size={13} strokeWidth={2.2} aria-hidden />
            </button>
          </span>
        ))}
        </div>
        <div>
        {TIPOS_EFEITO.map((tipo) => {
          const Icone = ICONE_EFEITO[tipo];
          return (
            <button key={tipo} type="button" className="rv-ambiente__pincel" aria-pressed={pincel === tipo} data-testid={`ambiente-${tipo}`} onClick={() => aoPincel(pincel === tipo ? null : tipo)}>
              <Icone size={17} strokeWidth={1.8} aria-hidden />{NOME_EFEITO[tipo]}
            </button>
          );
        })}
        <i />
        <button type="button" className="rv-ambiente__pincel is-ciano" aria-pressed={aberto === "cobertas"} data-testid="ambiente-cobertas" onClick={() => alternar("cobertas")}>
          <Umbrella size={17} strokeWidth={1.8} aria-hidden />Áreas cobertas
        </button>
        </div>
      </div></div>
    </section>
  );
}
