"use client";

/**
 * RÉGUA DO TESTE — as dez faces do d10 lado a lado, cada casa com o
 * resultado final que aquela face daria e a cor da faixa de margem.
 * Um traço claro marca onde começa o sucesso (a CD, ou o oponente), e
 * a casa do Dado Normal que saiu acende.
 *
 * Desenhada na proposta E de `/dev/rolagem-e` (no tamanho do chat). A
 * conta de cada casa sai de `resolverPericia`, a mesma regra que
 * gravou o log — a régua nunca tem aritmética própria.
 */

import type { CSSProperties } from "react";
import { FACES_DO_TESTE, resolverPericia, type RupturaRollResult } from "../../../../../lib/dice";
import { ACCENTS, RESULTS, type ResultKey } from "./ResultadoRolagem";
import "./regua-teste.css";

export interface AlvoDaRegua {
  cd: number | null;
  oponente: { resultado: number; iniciou: "eu" | "oponente" } | null;
}

function corDaFace(r: RupturaRollResult, classificacao = r.classificacaoMargem): string {
  if (classificacao) return RESULTS[classificacao].accent.hex;
  // Empate perdido no contestado: falhou sem faixa.
  if (r.sucesso === false) return ACCENTS.danger.hex;
  return "#6f83a3";
}

export function ReguaTeste({ atributoValor, periciaValor, modificador, bonusMargem, classificacaoEmDestaque, alvo, dado, sobrecarga, usado = "normal", previa = false, testId }: {
  atributoValor: number;
  periciaValor: number;
  modificador: number;
  bonusMargem?: number;
  /** Faixa aplicada ao resultado desta rolagem por um efeito posterior. */
  classificacaoEmDestaque?: ResultKey;
  alvo: AlvoDaRegua;
  /** A face do Dado Normal que saiu. */
  dado: number;
  /** A face do Dado de Sobrecarga (magista): um losango laranja sob a casa. */
  sobrecarga?: number | null;
  /** Qual dos dois vale: depois da troca, a luz vai para o de Sobrecarga. */
  usado?: "normal" | "sobrecarga";
  /** Hover no Sobrecarga: contorna a casa em que ele cairia. */
  previa?: boolean;
  testId?: string;
}) {
  const normal = dado;
  if (usado === "sobrecarga" && sobrecarga != null) dado = sobrecarga;
  const outro = usado === "sobrecarga" ? normal : sobrecarga ?? null;
  const faces = Array.from({ length: FACES_DO_TESTE }, (_, i) =>
    resolverPericia(
      {
        atributoId: "", atributoNome: "", atributoValor, periciaValor, modificador, bonusMargem,
        cd: alvo.oponente ? undefined : alvo.cd ?? undefined,
        oponente: alvo.oponente ?? undefined,
      },
      [i + 1],
    ),
  );
  const comAlvo = alvo.cd != null || alvo.oponente != null;
  const primeiroSucesso = faces.findIndex((f) => f.sucesso);
  const portao = primeiroSucesso < 0 ? FACES_DO_TESTE : primeiroSucesso;
  const foco = dado >= 1 && dado <= FACES_DO_TESTE ? faces[dado - 1] : null;

  return (
    <div className="rv-regua" data-testid={testId} style={{ ["--portao" as string]: portao } as CSSProperties}>
      <ol className="rv-regua-casas" aria-label="Resultado de cada face do d10">
        {faces.map((f, i) => {
          const face = i + 1;
          const classificacao = (face === dado ? classificacaoEmDestaque : undefined) ?? f.classificacaoMargem;
          return (
            <li key={face} className="rv-regua-casa" data-acesa={face === dado || undefined} data-outra={face === outro && face !== dado || undefined}
              style={{ ["--cf" as string]: comAlvo ? corDaFace(f, classificacao) : "#6f83a3" } as CSSProperties}
              aria-label={`Face ${face}: resultado ${f.total}${classificacao ? `, ${RESULTS[classificacao].label}` : ""}`}>
              <span className="rv-regua-total">{f.total}</span>
            </li>
          );
        })}
      </ol>
      {comAlvo && (
        <span className="rv-regua-portao" aria-hidden="true"
          data-borda={portao === 0 ? "inicio" : portao === FACES_DO_TESTE ? "fim" : undefined} />
      )}
      {foco && (
        <span className="rv-regua-foco" aria-hidden="true"
          style={{ ["--i" as string]: dado - 1, ["--c" as string]: comAlvo ? corDaFace(foco, classificacaoEmDestaque) : "#00d4ff" } as CSSProperties} />
      )}
      {previa && outro != null && outro >= 1 && outro <= FACES_DO_TESTE && (
        <span className="rv-regua-foco is-previa" aria-hidden="true"
          style={{ ["--i" as string]: outro - 1, ["--c" as string]: comAlvo ? corDaFace(faces[outro - 1]) : usado === "normal" ? "#ff8a1f" : "#00d4ff" } as CSSProperties} />
      )}
      {sobrecarga != null && sobrecarga >= 1 && sobrecarga <= FACES_DO_TESTE && (
        <span className="rv-regua-losango" aria-hidden="true" data-usado={usado === "sobrecarga" || undefined} data-testid={testId ? `${testId}-sobrecarga` : undefined}
          style={{ ["--i" as string]: sobrecarga - 1 } as CSSProperties} />
      )}
    </div>
  );
}

/**
 * O par Normal / Sobrecarga do magista (proposta E): os dois d10 que
 * saíram e o total que cada um daria. Vale o Normal; o de Sobrecarga
 * fica ao lado, apagado.
 */
export function ParSobrecarga({ atributoValor, periciaValor, modificador, bonusMargem, alvo, normal, sobrecarga, usado = "normal", onUsar, onDesfazer, onPrevia, ocupado = false }: {
  atributoValor: number;
  periciaValor: number;
  modificador: number;
  bonusMargem?: number;
  alvo: AlvoDaRegua;
  normal: number;
  sobrecarga: number;
  usado?: "normal" | "sobrecarga";
  /** Quem controla o personagem: o Sobrecarga vira botão de troca. */
  onUsar?: () => void;
  /** Depois da troca: clicar no Normal volta para ele (o mesmo Desfazer). */
  onDesfazer?: () => void;
  onPrevia?: (ligada: boolean) => void;
  ocupado?: boolean;
}) {
  const comAlvo = alvo.cd != null || alvo.oponente != null;
  const ler = (d: number) => resolverPericia(
    {
      atributoId: "", atributoNome: "", atributoValor, periciaValor, modificador, bonusMargem,
      cd: alvo.oponente ? undefined : alvo.cd ?? undefined,
      oponente: alvo.oponente ?? undefined,
    },
    [d],
  );
  const item = (natureza: "normal" | "sobrecarga", d: number) => {
    const r = ler(d);
    const margem = r.margem != null ? `${r.margem >= 0 ? "+" : "−"}${Math.abs(r.margem)}` : "";
    return (
      <span className="rv-mini" data-natureza={natureza} data-vale={natureza === usado || undefined}
        style={{ ["--cor" as string]: comAlvo ? corDaFace(r) : natureza === "normal" ? "#00d4ff" : "#ff8a1f" } as CSSProperties}>
        <span className="rv-mini-rot"><span>{natureza === "normal" ? "Normal" : "Sobrecarga"}</span><i>d10 {d}</i></span>
        <span className="rv-mini-v"><b>{r.total}</b>{margem}</span>
      </span>
    );
  };
  return (
    <div className="rv-par" data-testid="painel-feed-par">
      {onDesfazer && usado === "sobrecarga" ? (
        <button type="button" className="rv-mini-botao" data-testid="painel-feed-voltar-normal" disabled={ocupado}
          onPointerEnter={() => onPrevia?.(true)} onPointerLeave={() => onPrevia?.(false)}
          onFocus={() => onPrevia?.(true)} onBlur={() => onPrevia?.(false)}
          onClick={() => { onPrevia?.(false); onDesfazer(); }}
          aria-label={`Voltar ao Dado Normal: total ${ler(normal).total}. Desfaz a troca.`}>
          {item("normal", normal)}
        </button>
      ) : item("normal", normal)}
      {onUsar && usado === "normal" ? (
        <button type="button" className="rv-mini-botao" data-testid="painel-feed-usar-sobrecarga" disabled={ocupado}
          onPointerEnter={() => onPrevia?.(true)} onPointerLeave={() => onPrevia?.(false)}
          onFocus={() => onPrevia?.(true)} onBlur={() => onPrevia?.(false)}
          onClick={() => { onPrevia?.(false); onUsar(); }}
          aria-label={`Usar o Dado de Sobrecarga: total ${ler(sobrecarga).total}. Custa 1 Sobrecarga.`}>
          {item("sobrecarga", sobrecarga)}
        </button>
      ) : item("sobrecarga", sobrecarga)}
    </div>
  );
}
