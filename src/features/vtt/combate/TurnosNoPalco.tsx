"use client";

/**
 * O que o combate mostra o tempo todo: a rodada no alto e as placas de
 * cada lado. Nenhuma placa diz "é a sua vez" — PJ e PN alternarem é
 * combinação da mesa, e quem decide quando age é quem joga.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, Undo2 } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { segmentos } from "./Colapso";
import { estaForaDeAcao, nomeDaQueda } from "./estado";
import type { EstadoTrilha, Lado, Participante } from "./modelo";
import { encerrouTurno, guardouPa, segmentosDaPlaca, surpreso } from "./modelo";
import { corDoLado, corDosTracos, estiloVar, fundo } from "./pecas";

export function LinhaDaRodada({ trilha, narrador, onAvancar, onVoltar }: {
  trilha: EstadoTrilha; narrador: boolean; onAvancar: () => void;
  /** Desfaz a última passagem de janela ou rodada; ausente = nada para voltar. */
  onVoltar?: () => void;
}) {
  const lentos = trilha.janela === "lentos";
  const tregua = trilha.modo === "tregua";
  return (
    <div className="lnv" data-testid="combate-rodada">
      <div className="lnj">
        <span className="rn">Rodada<b>{trilha.rodada}</b></span>
        <i className="sp" />
        <span className={lentos && !tregua ? "jn l" : "jn"} data-testid="combate-janela">
          {tregua ? "Trégua" : trilha.modo === "emboscada" ? "Emboscada" : lentos ? "Turnos Lentos" : "Turnos Rápidos"}
        </span>
      </div>
      {/* Sem largura ao lado das abas, só os botões descem para a segunda linha. */}
      {narrador && (!tregua || onVoltar) && (
        <div className="lnj">
          {!tregua && (
            <button type="button" className="botao botao--neutro botao--p" onClick={onAvancar} data-testid="combate-avancar">
              {/* A emboscada é uma rodada só de até 2 PA: não há lentos. */}
              {lentos || trilha.modo === "emboscada" ? `Rodada ${trilha.rodada + 1}` : "Passar para os lentos"}
              <ChevronRight size={12} strokeWidth={2.4} aria-hidden="true" />
            </button>
          )}
          {onVoltar && (
            <button type="button" className="u jf-mini" onClick={onVoltar} aria-label="Voltar" data-testid="combate-voltar">
              <Undo2 size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Placa({ p, trilha, token, onFocar, onMenu }: { p: Participante; trilha: EstadoTrilha; token: TokenApresentacao | undefined; onFocar: () => void; onMenu: (x: number, y: number) => void }) {
  const apagada = encerrouTurno(p) || !!p.incapaz;
  const q = p.estado.queda, marcador = q?.marcador && !q.fim ? q : null, fora = estaForaDeAcao(p.estado);
  const nota = fora ? nomeDaQueda(p.estado) : p.incapaz ? p.incapaz.motivo : surpreso(trilha, p) ? "Surpreso" : p.estado.preparado !== null ? "Turno preparado" : guardouPa(p) ? "Guardou PA" : null;
  return (
    <button type="button" className={`u pr${marcador ? ` cl${marcador.estavel ? " es" : ""}` : fora ? " fe ko" : `${p.aberto ? " ag" : ""}${apagada ? " fe" : ""}`}`} onClick={onFocar} onContextMenu={(e) => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}
      style={estiloVar({ "--k": corDoLado(p.lado), "--l": corDosTracos(p.lado) })}
      aria-label={`${p.nome}${nota ? `, ${nota}` : p.aberto ? ", turno aberto" : apagada ? ", encerrou o turno" : ""}`}
      data-testid={`combate-placa-${p.id}`} data-aberto={p.aberto || undefined}>
      <span className="tpl">
        <span className={token?.retrato ? "tfc img" : "tfc"} style={token?.retrato ? fundo(token.retrato) : undefined}>
          {!token?.retrato && <b>{token?.sigla ?? p.nome.slice(0, 2).toUpperCase()}</b>}
        </span>
        <span className="tsg">{marcador ? segmentos(marcador).map((c, i) => <i key={i} className={c || undefined} />) : fora ? null : segmentosDaPlaca(trilha, p).map((q, i) => <i key={i} className={q === "guardado" ? "r" : q ? "v" : undefined} />)}</span>
      </span>
      <span className="di2">{nota ? `${p.nome} · ${nota}` : p.nome}</span>
    </button>
  );
}

/** Uma coluna; quando não cabe, rola e as setas dizem quantas ficaram de fora. */
function Coluna({ lado, trilha, tokenPorId, onFocar, onMenu }: {
  lado: Lado; trilha: EstadoTrilha; tokenPorId: ReadonlyMap<string, TokenApresentacao>; onFocar: (id: string) => void; onMenu: (id: string, x: number, y: number) => void;
}) {
  const daqui = trilha.participantes.filter((p) => p.lado === lado);
  const lista = useRef<HTMLDivElement>(null);
  const [fora, setFora] = useState({ acima: 0, abaixo: 0 });
  const medir = useCallback(() => {
    const el = lista.current;
    if (!el) return;
    const altura = 52;
    const acima = Math.round(el.scrollTop / altura);
    const abaixo = Math.round((el.scrollHeight - el.clientHeight - el.scrollTop) / altura);
    setFora((f) => (f.acima === acima && f.abaixo === abaixo ? f : { acima, abaixo }));
  }, []);
  useEffect(() => {
    const el = lista.current;
    if (!el) return;
    medir();
    const ob = new ResizeObserver(medir);
    ob.observe(el);
    return () => ob.disconnect();
  }, [medir, daqui.length]);
  const rolar = (sentido: 1 | -1) => lista.current?.scrollBy({ top: sentido * lista.current.clientHeight * 0.7, behavior: "smooth" });
  if (daqui.length === 0) return null;
  return (
    <div className={`tr ${lado}`} role="group" aria-label={lado === "pj" ? "PJ" : "PN"}>
      <em>{lado === "pj" ? "PJ" : "PN"}</em>
      <div className={`trl${fora.abaixo ? " b" : ""}${fora.acima ? " c" : ""}`} ref={lista} onScroll={medir}>
        {daqui.map((p) => <Placa key={p.id} p={p} trilha={trilha} token={tokenPorId.get(p.id)} onFocar={() => onFocar(p.id)} onMenu={(x, y) => onMenu(p.id, x, y)} />)}
      </div>
      {fora.acima > 0 && (
        <button type="button" className="u tst sobe" onClick={() => rolar(-1)} aria-label={`Mais ${fora.acima} acima`}>
          <ChevronRight size={13} strokeWidth={2.6} /><b>{fora.acima}</b>
        </button>
      )}
      {fora.abaixo > 0 && (
        <button type="button" className="u tst desce" onClick={() => rolar(1)} aria-label={`Mais ${fora.abaixo} abaixo`}>
          <ChevronRight size={13} strokeWidth={2.6} /><b>{fora.abaixo}</b>
        </button>
      )}
    </div>
  );
}

export function ColunasDeTurno(p: { trilha: EstadoTrilha; tokenPorId: ReadonlyMap<string, TokenApresentacao>; onFocar: (id: string) => void; onMenu: (id: string, x: number, y: number) => void }) {
  return (
    <div className="trs p mei">
      <Coluna lado="pj" {...p} />
      <Coluna lado="pn" {...p} />
    </div>
  );
}
