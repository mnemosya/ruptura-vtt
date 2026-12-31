"use client";

/**
 * Ferramenta Luz: energia da cena, salas, lado de fora e focos. A faixa de
 * baixo escolhe; a barra de cima ajusta o que está escolhido.
 * Visual das pranchetas do quadro "Escuridão" (`luz.css`).
 */

import { useCallback, useState, type ReactNode } from "react";
import { ChevronUp, Circle, Copy, Link2, Link2Off, Plus, Trash2 } from "lucide-react";
import { SeletorCor } from "@/components/ui/SeletorCor";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
import {
  ABERTURA_MAX, ABERTURA_MIN, comFormato, comNivel, CORES_DE_LUZ, corPersonalizada, type Foco, FOCO_NOVO, type FormatoDeFoco, FORMATOS_DE_FOCO,
  type LuzDeFora, luzDaSala, temInterruptor, type NivelDeLuz, pontosArredondados, porFoco, RAIO_MAX, tirarFoco,
} from "../../dominio/luz";
import { type P, paraAxial } from "../../dominio/visao";
import { useDicaPortal } from "../../painel/ui/DicaPortal";
import { Graus } from "../ambiente/FerramentaAmbiente";
import { IconeTipo } from "../PainelAreas";
import { type LuzNaMesa, type ModeloDeFoco, useLuzAoVivo } from "./useLuzDaCena";
import "../ambiente/ambiente.css";
import "./luz.css";

const noChao = (p: P) => pontosArredondados([paraAxial(p)])[0];
/** Livro 1.5: iluminação baixa e escuridão. */
export const NOME_DO_NIVEL = ["Apagada", "Baixa", "Acesa"] as const;
const REGRA_DO_NIVEL = ["Testes que dependem só da visão falham", "Testes que dependem da visão: –1", "Sem penalidade"] as const;
export const NOME_DO_FORMATO: Record<FormatoDeFoco, string> = { redondo: "Redondo", cone: "Cone", linha: "Linha" };
/** Uma linha nasce com a luz mais curta que a de um foco; o raio que já foi mexido fica. */
const RAIO_DA_LINHA = 3;
const comoNasce = (m: ModeloDeFoco, formato: FormatoDeFoco): ModeloDeFoco =>
  ({ ...m, formato, raio: formato === "linha" && m.raio === FOCO_NOVO.raio ? RAIO_DA_LINHA : formato !== "linha" && m.formato === "linha" && m.raio === RAIO_DA_LINHA ? FOCO_NOVO.raio : m.raio });
/** A cor que a amostra Personalizada propõe antes da primeira escolha. */
const PRIMEIRA_COR = "#c8a2ff";

function ComDica({ texto, frase, className, children }: { texto: string; frase?: boolean; className?: string; children: ReactNode }) {
  const { alvo, dica } = useDicaPortal(texto, { frase });
  return <span className={className} {...alvo}>{children}{dica}</span>;
}
function Chave({ rotulo, dica, ligada, aoMudar, testId }: { rotulo: string; dica: string; ligada: boolean; aoMudar: (v: boolean) => void; testId: string }) {
  return (
    <ComDica texto={dica} frase className="rv-ambiente__grupo rv-ambiente__grupo--chave">
      <SwitchVtt quadrado rotulo={rotulo} checked={ligada} onChange={aoMudar} testId={testId} />
    </ComDica>
  );
}
function Regua({ nome, rotulo, min, max, passo = 1, valor, unidade, largura, aoMudar }: {
  nome: string; rotulo: string; min: number; max: number; passo?: number; valor: number; unidade: string; largura: number; aoMudar: (v: number) => void;
}) {
  return (
    <div className="rv-ambiente__grupo">
      <span className="rv-ambiente__rotulo">{nome}</span>
      <div className="rv-graus rv-luz__regua">
        <span className="rv-graus__trilho"><i style={{ width: `${(valor - min) / (max - min) * 100}%` }} /></span>
        <input type="range" min={min} max={max} step={passo} value={valor} aria-label={rotulo} aria-valuetext={`${valor}${unidade}`} onChange={(e) => aoMudar(Number(e.target.value))} />
      </div>
      <b style={{ minWidth: largura }}>{valor}{unidade}</b>
    </div>
  );
}
function Nivel({ valor, varias, comRegra, aoMudar }: { valor: NivelDeLuz; varias?: boolean; comRegra: boolean; aoMudar: (n: NivelDeLuz) => void }) {
  return (
    <div className="rv-ambiente__grupo">
      <span className="rv-ambiente__rotulo">Luz</span>
      <Graus rotulo="Nível da luz" nomes={NOME_DO_NIVEL} valor={valor} aoMudar={(v) => aoMudar(v as NivelDeLuz)} />
      <span className="rv-ambiente__valor" style={{ minWidth: comRegra ? 236 : 58 }}>
        <b>{varias ? "Várias" : NOME_DO_NIVEL[valor]}</b>
        {comRegra && <span>{varias ? "Cada sala com o seu nível" : REGRA_DO_NIVEL[valor]}</span>}
      </span>
    </div>
  );
}
function Cores({ cor, raiz, aoMudar }: { /** `null`: cada sala com a sua. */ cor: string | null; raiz: HTMLElement | null; aoMudar: (cor: string, aoVivo: boolean) => void }) {
  const [amostra, setAmostra] = useState<HTMLButtonElement | null>(null);
  const [aberto, setAberto] = useState(false);
  const [ultima, setUltima] = useState(PRIMEIRA_COR);
  const pers = cor !== null && corPersonalizada(cor);
  return (
    <div className="rv-ambiente__grupo">
      <span className="rv-ambiente__rotulo">Cor</span>
      <span className="jf-cores" role="group" aria-label="Cor da luz">
        {Object.entries(CORES_DE_LUZ).map(([id, c]) => (
          <ComDica key={id} texto={c.nome}>
            <button type="button" className="jf-cor" aria-label={c.nome} aria-pressed={cor === id} style={{ "--jf-k": c.amostra } as React.CSSProperties}
              onClick={() => { setAberto(false); aoMudar(id, false); }}><span /></button>
          </ComDica>
        ))}
        <ComDica texto="Personalizada">
          <button ref={setAmostra} type="button" className="jf-cor rv-luz__pers" aria-label="Personalizada" aria-pressed={pers} aria-expanded={aberto} data-testid="luz-cor-personalizada"
            style={{ "--jf-k": pers ? cor : ultima } as React.CSSProperties}
            onClick={() => { if (!pers) aoMudar(ultima, false); setAberto((a) => !(a && pers)); }}><span /></button>
        </ComDica>
      </span>
      {aberto && pers && <SeletorCor valor={cor} onMudar={(c) => { setUltima(c); aoMudar(c, true); }} ancora={amostra} raiz={raiz} fechar={() => setAberto(false)} />}
    </div>
  );
}
function Formatos({ valor, aoMudar }: { valor: FormatoDeFoco; aoMudar: (f: FormatoDeFoco) => void }) {
  return (
    <div className="rv-ambiente__grupo rv-luz__botoes" role="group" aria-label="Formato do foco">
      {FORMATOS_DE_FOCO.map((f) => (
        <ComDica key={f} texto={NOME_DO_FORMATO[f]}>
          <button type="button" className="rv-luz__botao" aria-label={NOME_DO_FORMATO[f]} aria-pressed={valor === f} data-testid={`luz-formato-${f}`} onClick={() => aoMudar(f)}>
            {f === "redondo" ? <Circle size={17} strokeWidth={1.9} aria-hidden /> : <IconeTipo tipo={f} />}
          </button>
        </ComDica>
      ))}
    </div>
  );
}

export function FerramentaLuz({ luz, nomeDoToken, aoConcluirLinha }: { luz: LuzNaMesa; nomeDoToken: (id: string) => string; aoConcluirLinha: () => void }) {
  const { escolha, setEscolha, salas, salaEscolhida, mexer, aoVivo, ajustarSalas } = luz;
  const l = useLuzAoVivo(luz.rascunho, luz.valor);
  // A roda de cores é `fixed`: abre ao lado da ferramenta, e não dentro dela, que tem `transform`.
  const [raiz, setRaiz] = useState<HTMLElement | null>(null);
  const guardarRaiz = useCallback((el: HTMLElement | null) => setRaiz(el?.parentElement ?? null), []);
  const foco = escolha?.tipo === "foco" ? l.focos.find((f) => f.id === escolha.id) ?? null : null;
  const alternar = (tipo: "todas" | "fora") => setEscolha(escolha?.tipo === tipo ? null : { tipo });

  function barraDoFoco(f: Foco) {
    const nome = `foco:${f.id}`, mudar = (campos: Partial<Foco>, rotulo: string, corrido = false) => {
      const passo = (x: typeof l) => { const atual = x.focos.find((y) => y.id === f.id); return atual ? porFoco(x, { ...atual, ...campos }) : x; };
      if (corrido) aoVivo(passo, rotulo, `${nome}:${rotulo}`); else mexer(passo, rotulo, `${nome}:${rotulo}`);
    };
    const { id: _, pontos: __, token: ___, ...modelo } = f;
    return (
      <div className="rv-ambiente__barra" role="group" aria-label="Ajustes do foco" data-testid="luz-ajustes-foco">
        <div className="rv-ambiente__grupo rv-ambiente__titulo">Foco</div>
        <Formatos valor={f.formato} aoMudar={(formato) => mexer((x) => {
          const atual = x.focos.find((y) => y.id === f.id), t = atual?.token ? luz.tokensNaLuz.find((y) => y.id === atual.token) : null;
          // Virando linha, a luz solta do token fica no chão onde ele está.
          return atual ? porFoco(x, comFormato(t && formato === "linha" ? { ...atual, pontos: [noChao(t.centro)] } : atual, formato)) : x;
        }, "formato do foco")} />
        <Nivel valor={f.nivel} comRegra={false} aoMudar={(nivel) => mudar({ nivel }, "nível do foco", true)} />
        <Regua nome="Raio" rotulo="Raio da luz" min={1} max={RAIO_MAX} valor={f.raio} unidade=" m" largura={36} aoMudar={(raio) => mudar({ raio }, "raio do foco", true)} />
        {f.formato === "cone" && <Regua nome="Abertura" rotulo="Abertura do cone" min={ABERTURA_MIN} max={ABERTURA_MAX} passo={5} valor={f.abertura} unidade="°" largura={34} aoMudar={(abertura) => mudar({ abertura }, "abertura do cone", true)} />}
        <Cores cor={f.cor} raiz={raiz} aoMudar={(cor, corrido) => mudar({ cor }, "cor do foco", corrido)} />
        <Chave rotulo="Falhando" dica="A luz pisca." ligada={f.falhando} aoMudar={(falhando) => mudar({ falhando }, "foco falhando")} testId="luz-foco-falhando" />
        {f.token ? (
          <div className="rv-ambiente__grupo rv-luz__presa">
            <Link2 size={15} strokeWidth={1.9} aria-hidden /><span>Presa a <b>{nomeDoToken(f.token)}</b></span>
            <ComDica texto="Soltar no chão">
              <button type="button" className="rv-luz__botao" aria-label="Soltar no chão" data-testid="luz-foco-soltar" onClick={() => {
                const t = luz.tokensNaLuz.find((x) => x.id === f.token);
                mudar({ token: null, ...(t && { pontos: [noChao(t.centro)], direcao: t.direcao }) }, "soltar a luz do token");
              }}><Link2Off size={16} strokeWidth={1.9} aria-hidden /></button>
            </ComDica>
          </div>
        ) : (
          <Chave rotulo="Elétrico" dica="Apaga quando a energia cai. Desligue para fogueira, vela ou magia." ligada={f.eletrico} aoMudar={(eletrico) => mudar({ eletrico }, "foco elétrico")} testId="luz-foco-eletrico" />
        )}
        <div className="rv-ambiente__grupo rv-luz__botoes rv-luz__acoes">
          <ComDica texto="Duplicar">
            <button type="button" className="rv-luz__botao" aria-label="Duplicar o foco" data-testid="luz-foco-duplicar" onClick={() => setEscolha({ tipo: "colocar", modelo: { ...modelo, token: null }, pontos: [] })}><Copy size={16} strokeWidth={1.9} aria-hidden /></button>
          </ComDica>
          <ComDica texto="Remover">
            <button type="button" className="rv-luz__botao is-tira" aria-label="Remover o foco" data-testid="luz-foco-remover" onClick={() => mexer((x) => tirarFoco(x, f.id), "remover o foco")}><Trash2 size={16} strokeWidth={1.9} aria-hidden /></button>
          </ComDica>
        </div>
      </div>
    );
  }

  function barraDasSalas(alvos: typeof salas, titulo: string) {
    const estados = alvos.map((a) => luzDaSala(l, a.sala)), s = estados[0], igual = <K extends keyof typeof s>(k: K) => estados.every((x) => x[k] === s[k]);
    const nome = `salas:${titulo === "Sala" ? alvos[0].chave : "todas"}`;
    const mudar = (f: Parameters<typeof ajustarSalas>[1], rotulo: string, corrido = false) => (corrido ? aoVivo : mexer)(ajustarSalas(alvos, f), rotulo, `${nome}:${rotulo}`);
    const falhando = s.falhando && igual("falhando"), sensor = s.sensor && igual("sensor"), interruptor = estados.every((x, i) => temInterruptor(x, alvos[i].longa));
    return (
      <div className="rv-ambiente__barra" role="group" aria-label={`Ajustes: ${titulo}`} data-testid="luz-ajustes-salas">
        <div className="rv-ambiente__grupo rv-ambiente__titulo">{titulo}</div>
        <Nivel valor={s.nivel} varias={!igual("nivel")} comRegra aoMudar={(n) => mudar(comNivel(n), "nível da luz", true)} />
        <Cores cor={igual("cor") ? s.cor : null} raiz={raiz} aoMudar={(cor, corrido) => mudar(() => ({ cor }), "cor da luz", corrido)} />
        <div className="rv-luz__chaves">
          <Chave rotulo="Falhando" dica="A luz pisca." ligada={falhando} aoMudar={() => mudar(() => ({ falhando: !falhando }), "luz falhando")} testId="luz-sala-falhando" />
          <Chave rotulo="Interruptor" dica="Jogadores ao lado da porta acendem e apagam." ligada={interruptor} aoMudar={() => mudar(() => ({ interruptor: !interruptor }), "interruptor da luz")} testId="luz-sala-interruptor" />
          <Chave rotulo="Sensor" dica="Acende quando alguém entra e apaga quando a sala fica vazia." ligada={sensor} aoMudar={() => mudar(() => ({ sensor: !sensor }), "sensor da luz")} testId="luz-sala-sensor" />
        </div>
      </div>
    );
  }

  function barraDeFora() {
    const mudar = (campos: Partial<LuzDeFora>, rotulo: string, corrido = false) => (corrido ? aoVivo : mexer)((x) => ({ ...x, fora: { ...x.fora, ...campos } }), rotulo, `fora:${rotulo}`);
    return (
      <div className="rv-ambiente__barra" role="group" aria-label="Ajustes: Lado de fora" data-testid="luz-ajustes-fora">
        <div className="rv-ambiente__grupo rv-ambiente__titulo">Lado de fora</div>
        <Nivel valor={l.fora.nivel} comRegra aoMudar={(nivel) => mudar({ nivel }, "luz do lado de fora", true)} />
        <Cores cor={l.fora.cor} raiz={raiz} aoMudar={(cor, corrido) => mudar({ cor }, "cor do lado de fora", corrido)} />
      </div>
    );
  }

  const colocar = escolha?.tipo === "colocar" ? escolha : null;
  const barra = foco ? barraDoFoco(foco)
    : colocar ? (
      <div className="rv-ambiente__barra" role="group" aria-label="Novo foco" data-testid="luz-novo-foco">
        <div className="rv-ambiente__grupo rv-ambiente__titulo">Novo foco</div>
        <Formatos valor={colocar.modelo.formato} aoMudar={(formato) => setEscolha({ ...colocar, modelo: comoNasce(colocar.modelo, formato), pontos: [] })} />
        {colocar.pontos.length > 1 && <div className="rv-ambiente__grupo rv-luz__fim"><button type="button" className="botao botao--neutro botao--p" onClick={aoConcluirLinha}>Concluir</button></div>}
      </div>
    ) : escolha?.tipo === "fora" ? barraDeFora()
      : l.energia && escolha?.tipo === "todas" && salas.length ? barraDasSalas(salas, "Salas")
        : l.energia && salaEscolhida ? barraDasSalas([salaEscolhida], "Sala") : null;
  const dica = colocar ? (colocar.modelo.formato === "linha" ? "Clique ponto a ponto. Enter termina." : "Clique no mapa ou num token.")
    : foco ? (foco.token ? "A luz acompanha o token." : foco.formato === "linha" ? "Arraste os pontos para mudar o traço." : "Arraste até um token para prender.")
      : !l.energia ? "Quando a energia volta, cada sala fica como estava."
        : salas.length ? "Clique numa sala para acender ou apagar." : "Nenhuma sala fechada nesta cena.";

  return (
    <section ref={guardarRaiz} className="rv-ambiente rv-luz" aria-label="Ferramenta Luz" data-testid="ferramenta-luz" onPointerDown={(e) => e.stopPropagation()}
      // Depois do clique, o teclado volta a ser da mesa: Esc, Delete e desfazer.
      onClick={(e) => { const f = document.activeElement; if (e.detail && f instanceof HTMLInputElement && f.type !== "text") f.blur(); }}>
      {barra && <div key={foco?.id ?? escolha?.tipo} className={luz.puxando ? "rv-luz__cima is-longe" : "rv-luz__cima"}>{barra}</div>}
      <div className="rv-ambiente__faixa"><div className="rv-ambiente__linhas">
        <div>
          <span className={l.energia ? "rv-ambiente__clima is-on" : "rv-ambiente__clima"}>
            <SwitchVtt rotulo="Energia" checked={l.energia} testId="luz-energia" onChange={(energia) => {
              if (escolha?.tipo === "sala" || escolha?.tipo === "todas") setEscolha(null);
              mexer((x) => ({ ...x, energia }), energia ? "religar a energia" : "cortar a energia");
            }} />
          </span>
          {!l.energia && (
            <span className={l.emergencia ? "rv-ambiente__clima is-on" : "rv-ambiente__clima"}>
              <SwitchVtt rotulo="Luz de emergência" checked={l.emergencia} testId="luz-emergencia" onChange={(emergencia) => mexer((x) => ({ ...x, emergencia }), "luz de emergência")} />
            </span>
          )}
        </div>
        <div>
          {l.energia && salas.length > 0 && (
            <span className="rv-ambiente__clima is-on">
              <button type="button" aria-expanded={escolha?.tipo === "todas"} data-testid="luz-todas" onClick={() => alternar("todas")}>Todas as salas<ChevronUp size={13} strokeWidth={2.2} aria-hidden /></button>
            </span>
          )}
          <span className="rv-ambiente__clima is-on">
            <button type="button" aria-expanded={escolha?.tipo === "fora"} data-testid="luz-fora" onClick={() => alternar("fora")}>Lado de fora<ChevronUp size={13} strokeWidth={2.2} aria-hidden /></button>
          </span>
          <button type="button" className="rv-ambiente__pincel is-ciano" aria-pressed={!!colocar} data-testid="luz-novo" onClick={() => setEscolha(colocar ? null : { tipo: "colocar", modelo: FOCO_NOVO, pontos: [] })}>
            <Plus size={14} strokeWidth={2.2} aria-hidden />Foco de luz
          </button>
          <p className="rv-luz__dica">{dica}</p>
        </div>
      </div></div>
    </section>
  );
}
