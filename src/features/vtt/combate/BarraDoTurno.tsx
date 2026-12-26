"use client";

/**
 * A barra de quem está agindo: PA, metros, Reações, atalhos e o fim do
 * turno. Nada aqui trava: clicar num losango gasta ou devolve a qualquer
 * hora, e depois de encerrar a barra continua valendo.
 */

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronUp, Ellipsis, Menu, Pause } from "lucide-react";
import { FilledIcon } from "@/components/icons/FilledIcon";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { type Arsenal, type Opcao, atalhosDaBarra } from "./arsenal";
import { JanelaDaDescricao, type Leitura, useLerNaLista } from "./JanelaDaDescricao";
import { descricaoDe } from "./descricao";
import { EstadoNaBarra, estaForaDeAcao } from "./Colapso";
import { IconeDaOpcao } from "./icones";
import type { EstadoTrilha, Participante } from "./modelo";
import { type ComandoCombate, encerrouTurno, saldoDePa, surpreso, tetoDePa } from "./modelo";
import { useReserva } from "./reserva";
import { Custo, Retrato, corDoLado, estiloVar } from "./pecas";

/** Fecha com clique fora ou Esc. `antes` pode ficar com o gesto: devolve verdadeiro quando já fechou outra coisa. */
function useAberto(antes?: (alvo: Element | null) => boolean) {
  const antesRef = useRef(antes);
  antesRef.current = antes;
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node) && !antesRef.current?.(e.target as Element)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); if (!antesRef.current?.(null)) setAberto(false); } };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla, true);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", tecla, true); };
  }, [aberto]);
  return { aberto, setAberto, caixa };
}

function MagiasEItens({ arsenal, atalhos, leitura, onUsar, onAlternar }: { arsenal: Arsenal; atalhos: readonly Opcao[]; leitura: Leitura; onUsar: (o: Opcao) => void; /** Fecha a descrição aberta num atalho. */ onAlternar: () => void }) {
  const ler = useLerNaLista((o) => !!descricaoDe(o, leitura.catalogos)), { lida } = ler;
  const { aberto, setAberto, caixa } = useAberto((alvo) => { if (!lida?.fixa) return false; ler.fechar(); /* Num atalho, a lista sai junto: a descrição dele abriria por cima. */ return !alvo?.closest(".slt"); });
  const { fechar } = ler;
  useEffect(() => { if (!aberto) fechar(); }, [aberto, fechar]);
  // Sem espaço à direita da lista, a janela abre à esquerda.
  const [esquerda, setEsquerda] = useState(false), lsw = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const lista = lsw.current?.querySelector(".men.gr")?.getBoundingClientRect(), mesa = lsw.current?.closest(".cbt-mesa")?.getBoundingClientRect();
    if (lista && mesa) setEsquerda(lista.right + 8 + 360 > mesa.right - 8);
  }, [aberto, lida]);
  const grupos: { titulo: string; nota: string; itens: Opcao[] }[] = [
    { titulo: "Magias", nota: arsenal.vertentes, itens: arsenal.magias },
    { titulo: "Itens", nota: "Acesso Rápido", itens: arsenal.acessoRapido },
    { titulo: "Itens", nota: "Mochila", itens: arsenal.mochila },
    { titulo: "Armas", nota: "", itens: arsenal.armas.filter((a) => !atalhos.includes(a)) },
  ];
  const linha = (o: Opcao): ReactNode => (
    <button key={o.chave} type="button" className={`u lg um${lida?.o.chave === o.chave ? " lndo" : ""}`} role="menuitem" {...ler.naLinha(o)} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); if (descricaoDe(o, leitura.catalogos)) ler.fixar(o); }} onClick={() => { setAberto(false); onUsar(o); }}>
      <IconeDaOpcao o={o} tam={18} traco={1.7} />
      <span><b>{o.nome}</b><small>{[o.tipo, o.alcance].filter(Boolean).join(" · ")}</small></span>
      <Custo pa={o.pa} mana={o.mana} reacao={o.magia?.uso === "reacao"} /><kbd>{atalhos.includes(o) ? atalhos.indexOf(o) + 1 : ""}</kbd>
    </button>
  );
  return (
    <div className="cd" ref={caixa}>
      <button type="button" className={`u fb${aberto ? " on" : ""}`} aria-label="Magias e itens" aria-haspopup="menu" aria-expanded={aberto} onClick={() => { onAlternar(); setAberto((v) => !v); }} data-testid="combate-magias-e-itens"><Ellipsis size={22} strokeWidth={2.2} /></button>
      {!aberto && <span className="di2 ac">Magias e itens</span>}
      {aberto && (
        <div className={esquerda ? "lsw esq" : "lsw"} ref={lsw}><div className="men gr" role="menu" onPointerLeave={ler.sair}><div>
          {grupos.map((g) => g.itens.length > 0 && <span key={g.titulo + g.nota} style={{ display: "contents" }}><span className="mh">{g.titulo}<em>{g.nota}</em></span>{g.itens.map(linha)}</span>)}
        </div></div>
          {lida && <JanelaDaDescricao o={lida.o} atalhos={atalhos} leitura={leitura} onFechar={fechar} {...ler.naJanela} />}
        </div>
      )}
    </div>
  );
}

export function BarraDoTurno({ trilha, p, token, narrador, arsenal, leitura, escolhida, ferramentas, onComando, onUsar, onMenu, onFerramentas }: {
  trilha: EstadoTrilha; p: Participante; token: TokenApresentacao | undefined; narrador: boolean;
  /** `null` = sem ficha ligada, ou de outra pessoa. */ arsenal: Arsenal | null; leitura: Leitura | null;
  /** Chave da arma já escolhida, à espera do alvo ou no cartão. */ escolhida: string | null;
  ferramentas: boolean;
  onComando: (c: ComandoCombate) => void; onUsar: (o: Opcao) => void;
  onMenu: (botao: HTMLElement) => void; onFerramentas: () => void;
}) {
  const { aberto: menu, setAberto: setMenu, caixa } = useAberto();
  const atalhos = arsenal ? atalhosDaBarra(arsenal) : [];
  /** O atalho com a descrição aberta. */
  const { aberto: lendo, setAberto: setLendo, caixa: caixaLida } = useAberto(), [chaveLida, setChaveLida] = useState<string | null>(null);
  const lido = lendo ? atalhos.find((o) => o.chave === chaveLida) ?? null : null;
  const temMais = !!arsenal && arsenal.magias.length + arsenal.acessoRapido.length + arsenal.mochila.length > 0;
  const tregua = trilha.modo === "tregua";
  const saldo = saldoDePa(trilha, p), teto = tetoDePa(trilha, p), reserva = Math.min(useReserva(p.id), Math.max(0, saldo));
  const reacoes = p.reacoesTotal ?? 0, reacoesLivres = Math.max(0, reacoes - (p.reacoesGastas ?? 0));
  const sobra = p.mov?.sobra ?? 0;
  const encerrado = encerrouTurno(p), fora = estaForaDeAcao(p.estado), guardou = !fora && !tregua ? p.estado.preparado : null;
  return (
    <div className="bs m d" role="group" aria-label={`Turno de ${p.nome}`} data-testid="combate-barra">
      <button type="button" className="u fb" aria-label="Menu da mesa" onClick={(e) => onMenu(e.currentTarget)} data-testid="combate-menu"><Menu size={24} strokeWidth={2} /></button>
      <span className="cd" data-ferramentas-do-turno>
        <button type="button" className={`u fb${ferramentas ? " on" : ""}`} aria-label="Ferramentas" aria-expanded={ferramentas} onClick={onFerramentas} data-testid="combate-ferramentas"><FilledIcon icon="noun_tools_8326791" size={24} /></button>
        {!ferramentas && <span className="di2 ac">Ferramentas</span>}
      </span>
      <span className="fs" />
      {narrador && (
        <>
          <span className="quem" style={estiloVar({ "--k": corDoLado(p.lado) })}><span className="ps"><Retrato token={token} lado={p.lado} /></span><span className="qn">{p.nome}</span></span>
        </>
      )}
      {fora && <EstadoNaBarra e={p.estado} />}
      {!fora && !tregua && guardou === null && !surpreso(trilha, p) && (
        <div className="rec" aria-label={`${saldo} PA`} data-testid="combate-pa">
          <b>{saldo - reserva}</b>
          <span>PA
            <span className="lz">
              {Array.from({ length: p.paTotal }, (_, i) => {
                // Gasta da esquerda para a direita: o que sobra por último é o PA do turno lento.
                const cheio = i >= p.paGasto && i < teto;
                return (
                  <span key={i} style={{ display: "contents" }}>
                    {i === 2 && <u />}
                    <button type="button" className={`u pip${cheio ? (i < p.paGasto + reserva ? " p" : " c") : ""}${i >= 2 ? " a" : ""}`} aria-label={cheio ? "Gastar PA" : "Recuperar PA"}
                      disabled={i >= teto} onClick={() => onComando({ t: "pa", id: p.id, gasto: p.paGasto + (cheio ? 1 : -1) })}>
                      <i /><span className="di2">{cheio ? "Gastar PA" : "Recuperar PA"}</span>
                    </button>
                  </span>
                );
              })}
            </span>
          </span>
        </div>
      )}
      {!fora && surpreso(trilha, p) && <div className="rec"><span>Surpreso</span></div>}
      {!fora && guardou === null && sobra > 0 && !tregua && (
        <div className="rec lvm cd" data-testid="combate-metros">
          <b>{sobra}</b><span>Metros<span className="lvb"><i style={{ width: `${Math.min(100, (sobra / Math.max(1, p.mov!.total)) * 100)}%` }} /></span></span>
          <span className="di2 ac">Do último {p.mov!.forma === "correr" ? "Correr" : "Andar"}, sem gastar PA</span>
        </div>
      )}
      {!fora && reacoes > 0 && (
        <div className="rec" style={{ padding: "0 4px 0 12px" }} aria-label={`${reacoesLivres} de ${reacoes} Reações`} data-testid="combate-reacoes">
          <b>{reacoesLivres}</b><span>Reações
            <span className="lz">
              {Array.from({ length: reacoes }, (_, i) => {
                const cheia = i < reacoesLivres;
                return (
                  <button key={i} type="button" className={`u rea${cheia ? " c" : ""}`} aria-label={cheia ? "Gastar Reação" : "Recuperar Reação"}
                    onClick={() => onComando({ t: "reacoes", id: p.id, gastas: (p.reacoesGastas ?? 0) + (cheia ? 1 : -1) })}>
                    <i /><span className="di2">{cheia ? "Gastar Reação" : "Recuperar Reação"}</span>
                  </button>
                );
              })}
            </span>
          </span>
        </div>
      )}
      {!fora && guardou === null && arsenal && (temMais || atalhos.length > 0) && (
        <>
          <span className="fs" />
          <div className="sls" ref={caixaLida}>
            {atalhos.map((o, i) => (
              <div key={o.chave} className={lido === o ? "cd slt lndo" : "cd slt"} onContextMenu={(e) => {
                e.preventDefault(); e.stopPropagation();
                if ((e.target as HTMLElement).closest(".lei") || !leitura || !descricaoDe(o, leitura.catalogos)) return;
                setChaveLida(o.chave); setLendo(lido !== o);
              }}>
                <button type="button" className={o.chave === escolhida ? "u fb on" : "u fb"} aria-label={o.nome} aria-pressed={o.golpe ? o.chave === escolhida : undefined} onClick={() => { setLendo(false); onUsar(o); }} data-testid={`combate-atalho-${i + 1}`}>
                  <IconeDaOpcao o={o} tam={22} tamArma={23} traco={1.7} /><kbd>{i + 1}</kbd>
                  {o.municao && <span className="mub"><i style={{ width: `${Math.min(100, (o.municao.atual / Math.max(1, o.municao.max)) * 100)}%` }} /></span>}
                </button>
                <span className="di2 ac">{o.nome}<span className="r2">{o.alcance}</span><Custo pa={o.pa} mana={o.mana} reacao={o.magia?.uso === "reacao"} /></span>
                {lido === o && leitura && <JanelaDaDescricao o={o} atalhos={atalhos} leitura={leitura} solta onFechar={() => setLendo(false)} />}
              </div>
            ))}
            {temMais && leitura && <MagiasEItens arsenal={arsenal} atalhos={atalhos} leitura={leitura} onUsar={onUsar} onAlternar={() => setLendo(false)} />}
          </div>
        </>
      )}
      {guardou !== null && (
        <>
          <span className="fs" />
          <button type="button" className="u ba gat" disabled={reacoesLivres < 1} onClick={() => onComando({ t: "gatilho", id: p.id })} data-testid="combate-agir-agora">Agir agora<small>{guardou} PA</small><small>1 Reação</small></button>
        </>
      )}
      {!fora && !tregua && guardou === null && (
        <>
          <span className="fs" />
          <div className="par" style={{ position: "relative" }} ref={caixa}>
            <button type="button" className="u ba" disabled={encerrado} onClick={() => onComando({ t: "encerrar", id: p.id })} data-testid="combate-encerrar-turno">
              {encerrado ? "Turno encerrado" : "Encerrar turno"}
            </button>
            {!encerrado && !p.fragmentouEm && (
              <button type="button" className="u ba" aria-label="Outras formas de encerrar" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)} data-testid="combate-mais-turno"><ChevronUp size={13} strokeWidth={2.6} /></button>
            )}
            {menu && (
              <div className="men" role="menu" style={{ width: 330 }}><div>
                <button type="button" role="menuitem" className="u lg um" onClick={() => { setMenu(false); onComando({ t: "fragmentar", id: p.id }); }} data-testid="combate-fragmentar">
                  <Pause size={18} strokeWidth={1.7} /><span><b>Fragmentar turno</b><small>Guarda os PA e volta depois na rodada</small></span><span />
                </button>
              </div></div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
