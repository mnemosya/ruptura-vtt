"use client";

/** O cartão do Ponto de Acesso: com o que entrar, a que distância e o teste. */

import { useState } from "react";
import { KeyRound, Plug } from "lucide-react";
import { ACOES_TRAMA, CLASSES_TRAMA, NOME_PERICIA_TRAMA, ramDoMergulho, type InterfaceTramaV12 } from "@/lib/rulesetV12/trama";
import type { AcaoDoOperador, OperadorDaTrama, TramaDoJogador } from "../../acoes/tramaActions";
import type { PontoVisto } from "../../dominio/tramaSessao";
import { CartaoDaTrama, LinhaDaTrama } from "./CartaoDaTrama";
import { Botao, Passo } from "./pecas";

const PA = { pa: ACOES_TRAMA.conectar.pa, ram: 0 };
type Tela = { x: number; y: number };

export function CartaoConectar({ trama: v, ponto, em, centro, raioDe, operador: op, metros, parado, onEntrar, onFechar }: {
  trama: TramaDoJogador; ponto: PontoVisto; em: Tela;
  /** Meio do personagem na tela, e o raio de tantos metros em pontos. */
  centro: Tela | null; raioDe: (m: number) => number;
  operador: OperadorDaTrama; metros: number; parado: boolean;
  onEntrar: (a: AcaoDoOperador) => void; onFechar: () => void;
}) {
  const [qual, setQual] = useState<InterfaceTramaV12["id"]>(op.interfaces[0].id), [mana, setMana] = useState(1);
  const i = op.interfaces.find((x) => x.id === qual) ?? op.interfaces[0], mergulho = i.id === "mergulho", longe = metros > i.alcanceM, semMana = mergulho && op.mana < mana;
  const bonus = op.mente + (op.pericias.tecnomagia ?? 0), raio = raioDe(i.alcanceM), base = { alvo: ponto.id, via: i.id, ...(mergulho ? { mana } : {}) };
  return (
    <>
      {centro && (
        <svg className="anl" aria-hidden="true">
          <circle cx={centro.x} cy={centro.y} r={raio} />
          <text x={centro.x} y={Math.min(centro.y + raio + 22, window.innerHeight - 96)} textAnchor="middle">{`${i.nome} · ${i.alcanceM} m`.toUpperCase()}</text>
        </svg>
      )}
      <CartaoDaTrama ancora={em} folga={25} junto={ponto.id} titulo={ponto.n} sub={`Ponto de Acesso · a ${metros} m`} corDoSub={longe ? "am" : ""} refazer={i.id} onFechar={() => onFechar()} testId="trama-conectar">
        {op.interfaces.length > 1 && (
          <div className="seg cheio">{op.interfaces.map((x) => <Botao key={x.id} aria-pressed={x.id === i.id} onClick={() => setQual(x.id)}>{x.nome}</Botao>)}</div>
        )}
        {mergulho && (
          <div className="manas">
            <span className="stp"><em>Mana</em><Passo rotulo="a Mana" menos={() => setMana(mana - 1)} mais={() => setMana(mana + 1)} min={mana <= 1} max={mana >= op.mana}><b>{mana}</b></Passo></span>
            <span className="val"><b>{ramDoMergulho(mana)}</b><span>RAM</span></span>
          </div>
        )}
        <div className="ls">
          <LinhaDaTrama icone={Plug} nome={mergulho ? "Mergulhar" : "Conectar"} sub={`${CLASSES_TRAMA[v.classe].nome} · CD ${CLASSES_TRAMA[v.classe].cd} · ${NOME_PERICIA_TRAMA.tecnomagia} +${bonus}`} custo={PA} acao="conectar"
            desligada={parado || longe || semMana} onClick={() => onEntrar({ acao: mergulho ? "mergulho" : "conectar", titulo: mergulho ? "Mergulho" : "Conectar", ...base })} />
          <LinhaDaTrama icone={KeyRound} nome="Usar uma credencial" sub="Entra sem teste" custo={PA} acao="credencial"
            desligada={parado || longe || semMana} onClick={() => onEntrar({ acao: "credencial", titulo: "Usar uma credencial", ...base })} />
        </div>
      </CartaoDaTrama>
    </>
  );
}
