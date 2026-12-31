"use client";

/**
 * Estudo: duas direções para a janela "Configurações da mesa".
 * Nada aqui grava: os campos guardam o valor na própria página e o
 * estado "Salvando / Salvo" é encenado, no ritmo do salvamento real.
 */

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, ImageUp, Pencil, X } from "lucide-react";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
import { RANKINGS_V12, REGIOES_V12, type RankingV12, type RegiaoIdV12 } from "@/lib/rulesetV12";

/** Vastra primeiro, como no Criar campanha. */
const REGIOES: RegiaoIdV12[] = ["vastra", ...(Object.keys(REGIOES_V12) as RegiaoIdV12[]).filter((id) => id !== "vastra")];

type Salvar = "parado" | "salvando" | "salvo";

function useRascunho() {
  const [nome, setNome] = useState("Teste · Visão");
  const [regiao, setRegiao] = useState<RegiaoIdV12 | null>("vastra");
  const [ranking, setRanking] = useState<RankingV12>("F");
  const [capa, setCapa] = useState<string | null>(null);
  const [salvar, setSalvar] = useState<Salvar>("parado");
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (espera.current) clearTimeout(espera.current); }, []);

  /** Encena o salvamento automático: espera a digitação parar, grava, confirma. */
  function gravar(demora = 0) {
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      setSalvar("salvando");
      espera.current = setTimeout(() => setSalvar("salvo"), 450);
    }, demora);
  }

  const arte: CSSProperties = capa || regiao
    ? { backgroundImage: `url('${capa ?? `/forja/regioes/${regiao}.webp`}')` }
    : { backgroundImage: "linear-gradient(140deg, #0f3a4a, #06121c)" };

  return {
    nome, regiao, ranking, capa, salvar, arte,
    nomeVazio: !nome.trim(),
    mudarNome: (v: string) => { setNome(v); if (v.trim()) gravar(700); },
    mudarRegiao: (v: RegiaoIdV12 | null) => { setRegiao(v); gravar(); },
    mudarRanking: (v: RankingV12) => { setRanking(v); gravar(); },
    mudarCapa: (arquivo: File | null) => {
      setCapa((antes) => { if (antes) URL.revokeObjectURL(antes); return arquivo ? URL.createObjectURL(arquivo) : null; });
      gravar();
    },
  };
}
type Rascunho = ReturnType<typeof useRascunho>;

/** A moldura de Participantes e do Organizador (`og`), parada na página em vez de flutuar. */
function Janela({ largura, salvar, children }: { largura: number; salvar: Salvar; children: ReactNode }) {
  return (
    <div className="og og-ch dcf-jan" style={{ width: largura }} role="group" aria-label="Configurações da mesa">
      <div className="og-casco og-ch">
        <div className="og-janela-cab">
          <div className="og-marca">
            <div className="og-tag">// Mesa da campanha</div>
            <h2>Configurações<span>.</span></h2>
          </div>
          <span className="og-tag dcf-salvar" aria-live="polite" data-estado={salvar}>
            {salvar === "salvando" && "Salvando…"}
            {salvar === "salvo" && <><Check size={12} strokeWidth={2.6} aria-hidden="true" /> Salvo</>}
          </span>
          <button type="button" className="og-quad" aria-label="Fechar"><X size={16} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function BotoesDaCapa({ r, sobre }: { r: Rascunho; sobre?: boolean }) {
  const campo = useRef<HTMLInputElement>(null);
  const extra = sobre ? " botao--sobre" : "";
  return (
    <>
      <input ref={campo} type="file" accept="image/png,image/jpeg,image/webp" hidden
        onChange={(e) => { r.mudarCapa(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      {r.capa && <button type="button" className={`botao botao--outline botao--neutro botao--p${extra}`} onClick={() => r.mudarCapa(null)}>Remover capa</button>}
      <button type="button" className={`botao botao--neutro botao--p${extra}`} onClick={() => campo.current?.click()}>
        <ImageUp size={13} aria-hidden="true" /> {r.capa ? "Trocar capa" : "Escolher capa"}
      </button>
    </>
  );
}

function Rankings({ r }: { r: Rascunho }) {
  return (
    <div className="pt-chips dcf-ranks" role="group" aria-label="Ranking em que os personagens começam">
      {RANKINGS_V12.map((rank) => (
        <button key={rank} type="button" aria-pressed={r.ranking === rank} className="pt-chip" onClick={() => r.mudarRanking(rank)}>{rank}</button>
      ))}
    </div>
  );
}

function Secao({ nome }: { nome: string }) {
  return <div className="pt-gestao-cab"><span className="og-tag">{nome}</span><i /></div>;
}

function Chips<T extends string>({ nome, opcoes, valor, onMudar }: { nome: string; opcoes: readonly (readonly [T, string])[]; valor: T; onMudar: (v: T) => void }) {
  return (
    <div className="pt-chips" role="group" aria-label={nome}>
      {opcoes.map(([id, rotulo]) => <button key={id} type="button" aria-pressed={valor === id} className="pt-chip" onClick={() => onMudar(id)}>{rotulo}</button>)}
    </div>
  );
}

function Grupo({ rotulo, sobre, children }: { rotulo: string; sobre?: string; children: ReactNode }) {
  return (
    <div className="dcf-grupo">
      <span className="og-tag dcf-rotulo">{rotulo}</span>
      {children}
      {sobre && <span className="dcf-sobre">{sobre}</span>}
    </div>
  );
}

/** O cartão: capa, nome escrito em cima dela e a linha de região e ranking. */
function Cartao({ r }: { r: Rascunho }) {
  const idNome = useId();
  return (
    <div className="dcf-a-capa" style={r.arte}>
      <span className="dcf-a-veu" aria-hidden="true" />
      <div className="dcf-a-capa-acoes"><BotoesDaCapa r={r} sobre /></div>
      <div className="dcf-a-texto">
        <span className="dcf-a-sobr">◆ Narrador</span>
        <label className="dcf-a-nome" htmlFor={idNome} data-vazio={r.nomeVazio || undefined}>
          <input id={idNome} value={r.nome} maxLength={120} placeholder="Nome da campanha" aria-label="Nome da campanha"
            onChange={(e) => r.mudarNome(e.target.value)} />
          <Pencil size={14} aria-hidden="true" />
        </label>
        {r.nomeVazio
          ? <span className="dcf-a-erro" role="alert">Dê um nome à campanha.</span>
          : <span className="dcf-a-meta">{r.regiao ? `Região · ${REGIOES_V12[r.regiao].nome}` : "Sem região"} · Rank {r.ranking}</span>}
      </div>
    </div>
  );
}

function Regioes({ r }: { r: Rascunho }) {
  return (
    <div className="dcf-chips" role="group" aria-label="Região onde os personagens começam">
      {REGIOES.map((id) => {
        const on = r.regiao === id;
        return (
          <button key={id} type="button" aria-pressed={on} className="dcf-chip" onClick={() => r.mudarRegiao(on ? null : id)}>
            { }
            <img src={`/forja/regioes/${id}.webp`} alt="" />
            {on && <span className="dcf-chip-check" aria-hidden="true"><Check size={11} strokeWidth={3.4} /></span>}
            <span className="dcf-chip-nome">{REGIOES_V12[id].nome}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── A · escolhida, sem a descrição ─────────────────────────────────── */
function OpcaoA() {
  const r = useRascunho();
  return (
    <Janela largura={560} salvar={r.salvar}>
      <div className="dcf-a">
        <Cartao r={r} />
        <div className="dcf-a-bloco">
          <Secao nome="Personagens novos" />
          <Grupo rotulo="Região onde começam"><Regioes r={r} /></Grupo>
          <Grupo rotulo="Ranking em que começam"><Rankings r={r} /></Grupo>
        </div>
      </div>
    </Janela>
  );
}

/* ── A com o que pode entrar ────────────────────────────────────────── */
const PARTES = [["personagens", "Personagens"], ["mesa", "Na mesa"], ["mapa", "Jogadores no mapa"], ["encerrar", "Gerenciar"]] as const;
type Parte = (typeof PARTES)[number][0];
const QUEM_CRIA = [["narrador", "Só o narrador"], ["todos", "Narrador e jogadores"]] as const;
const POR_JOGADOR = [["1", "1"], ["2", "2"], ["3", "3"], ["livre", "Sem limite"]] as const;
const EVOLUCAO = [["narrador", "O narrador libera"], ["jogador", "O jogador decide"]] as const;

function OpcaoCompleta() {
  const r = useRascunho();
  const [parte, setParte] = useState<Parte>("personagens");
  const [quemCria, setQuemCria] = useState<(typeof QUEM_CRIA)[number][0]>("todos");
  const [porJogador, setPorJogador] = useState<(typeof POR_JOGADOR)[number][0]>("1");
  const [evolucao, setEvolucao] = useState<(typeof EVOLUCAO)[number][0]>("narrador");
  const [chaves, setChaves] = useState({ trazer: true, pv: false, rolagens: false, mercado: true, liberar: true, chat: true, pausar: true, mover: true, medir: true, marcar: true });
  const chave = (id: keyof typeof chaves, rotulo: string, sub: string) => (
    <label className="dcf-acao">
      <div><b>{rotulo}</b><span>{sub}</span></div>
      <SwitchVtt quadrado checked={chaves[id]} nomeAcessivel={rotulo} onChange={(v) => { setChaves((c) => ({ ...c, [id]: v })); r.mudarRanking(r.ranking); }} />
    </label>
  );
  const salvou = <T,>(set: (v: T) => void) => (v: T) => { set(v); r.mudarRanking(r.ranking); };
  return (
    <Janela largura={820} salvar={r.salvar}>
      <div className="dcf-a">
        <Cartao r={r} />
        <div className="dcf-c">
          <nav className="og-trilha" aria-label="Partes das configurações">
            {PARTES.map(([id, nome]) => (
              <button key={id} type="button" className="og-cat" aria-current={parte === id} onClick={() => setParte(id)}><span>{nome}</span></button>
            ))}
          </nav>
          <div className="dcf-c-corpo">
            {parte === "personagens" && <>
              <Grupo rotulo="Região onde começam"><Regioes r={r} /></Grupo>
              <Grupo rotulo="Ranking em que começam"><Rankings r={r} /></Grupo>
              <div className="dcf-par">
                <Grupo rotulo="Quem cria personagem"><Chips nome="Quem cria personagem" opcoes={QUEM_CRIA} valor={quemCria} onMudar={salvou(setQuemCria)} /></Grupo>
                <Grupo rotulo="Personagens por jogador"><Chips nome="Personagens por jogador" opcoes={POR_JOGADOR} valor={porJogador} onMudar={salvou(setPorJogador)} /></Grupo>
              </div>
              <Grupo rotulo="Subida de ranking"><Chips nome="Subida de ranking" opcoes={EVOLUCAO} valor={evolucao} onMudar={salvou(setEvolucao)} /></Grupo>
              {chave("trazer", "Aceitar personagens de outras campanhas", "O jogador traz uma cópia de um personagem que já tem.")}
            </>}
            {parte === "mesa" && <>
              {chave("pausar", "Pausar a mesa sem o narrador", "Com o narrador fora, os jogadores não movem tokens nem agem no mapa. Ficha e Chat Log continuam abertos.")}
              {chave("pv", "Mostrar o PV dos PN aos jogadores", "Todo PN novo entra no mapa com o PV à vista. Dá para mudar em cada token.")}
              {chave("rolagens", "Esconder as rolagens do narrador", "Os jogadores veem que houve uma rolagem, mas não o resultado.")}
              {chave("liberar", "Liberar ataques e testes um a um", "O ataque ou teste de um jogador só vale depois que o narrador libera.")}
              {chave("mercado", "Abrir o Mercado aos jogadores", "Os jogadores compram quando quiserem.")}
              {chave("chat", "Guardar o Chat Log entre sessões", "Mensagens e rolagens continuam lá na sessão seguinte.")}
            </>}
            {parte === "mapa" && <>
              {chave("mover", "Mover o próprio token fora do turno", "Em combate, o jogador anda mesmo quando a vez é de outro.")}
              {chave("medir", "Medir distâncias", "Os jogadores usam a régua no mapa.")}
              {chave("marcar", "Marcar no mapa", "Os jogadores desenham marcações que a mesa toda vê.")}
            </>}
            {parte === "encerrar" && <>
              <div className="dcf-acao"><div><b>Assistente do narrador</b><span>Uma pessoa da mesa passa a usar as ferramentas do narrador. Só o narrador abre esta janela.</span></div><button type="button" className="botao botao--outline botao--neutro botao--p">Escolher assistente</button></div>
              <div className="dcf-acao"><div><b>Passar a narração</b><span>Outra pessoa da mesa assume como narrador. Você continua na campanha, jogando.</span></div><button type="button" className="botao botao--outline botao--neutro botao--p">Escolher quem assume</button></div>
              <div className="dcf-acao"><div><b>Arquivar campanha</b><span>A campanha some de Minhas Campanhas e pode ser restaurada depois.</span></div><button type="button" className="botao botao--outline botao--neutro botao--p">Arquivar</button></div>
              <div className="dcf-acao"><div><b>Excluir campanha</b><span>Apaga de vez as cenas, os personagens e os registros.</span></div><button type="button" className="botao botao--outline botao--vermelho botao--p">Excluir</button></div>
            </>}
          </div>
        </div>
      </div>
    </Janela>
  );
}

const OPCOES = [
  {
    id: "a", nome: "A · escolhida, sem a descrição", Janela: OpcaoA,
    sobre: "O que existe hoje: nome, capa, região e ranking inicial.",
  },
  {
    id: "c", nome: "A · com o que pode entrar", Janela: OpcaoCompleta,
    sobre: "O cartão continua no topo. Embaixo, quatro partes na trilha do lado. Só região e ranking existem hoje: o resto é proposta, e nada aqui grava.",
  },
] as const;

export function PreviaConfiguracoes() {
  return (
    <main className="dcf">
      <header>
        <h1>Configurações da mesa</h1>
        <p>Direção A, com a moldura, os campos e os chips de Participantes. À direita, o que mais poderia morar nesta janela.</p>
      </header>
      <div className="dcf-opcoes">
        {OPCOES.map((o) => (
          <section key={o.id}>
            <h2>{o.nome}</h2>
            <p>{o.sobre}</p>
            <div className="dcf-palco"><o.Janela /></div>
          </section>
        ))}
      </div>
    </main>
  );
}
