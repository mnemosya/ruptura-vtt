"use client";

/**
 * DICA que não é recortada por nada.
 *
 * A `.rv-dica` comum é `position: absolute` dentro do próprio controle
 * — e some quando o controle vive numa caixa que rola. Não é um caso
 * raro: o trilho de pastas do catálogo tem `overflow-y: auto`, e
 * overflow num eixo recorta nos DOIS, então a dica batia na borda da
 * coluna e era cortada. O balão nativo (`title`) resolve o recorte mas
 * traz o atraso e o desenho do sistema operacional, que não são os
 * desta mesa.
 *
 * Esta versão é `position: fixed` com a posição MEDIDA do alvo na hora
 * de abrir — a mesma receita que `BotaoDeclarar` (`_turnos`) já usava
 * pro trilho de facções, aqui separada pra ser reusada em vez de
 * copiada.
 *
 * Sem `title` em quem usa isto: o balão nativo apareceria por cima
 * deste, com outro atraso e outro estilo. O texto continua no
 * `aria-label`/`aria-describedby` de quem chama.
 */

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { aquecer, dicaQuente, esfriar } from "../../../../_design/dicaQuente";
import { useCamada } from "../../../../_design/camadas";
import { descreverAlvo, ESPERA_DICA_MS } from "../_painel/ui/DicaPortal";

export interface AlvoDaDica {
  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => void;
  onMouseLeave: () => void;
  onPointerDown: () => void;
}

/**
 * Devolve os handlers pro alvo e o balão pra renderizar ao lado dele.
 *
 * `lado` decide de que lado do alvo o balão nasce: "esquerda" é o
 * padrão porque estas dicas vivem em colunas encostadas na borda
 * direita da tela, onde abrir pra direita sairia da janela.
 */
export function useDicaFlutuante(
  texto: string,
  opcoes: {
    /**
     * `"auto"` (padrão) escolhe o lado com ESPAÇO: a dica é `fixed`, e
     * por isso não é recortada por caixa nenhuma — mas ainda pode sair
     * da TELA, que foi o que aconteceu abrindo pra esquerda a partir do
     * trilho de pastas, encostado na borda esquerda da gaveta.
     */
    lado?: "esquerda" | "direita" | "auto";
    /**
     * Cor da espinha e do texto — quando a dica explica um elemento que
     * JÁ é uma cor (um selo de presença, por exemplo), repetir a cor
     * dele aqui é o que amarra os dois; com o acento padrão, a dica de
     * um selo verde e a de um âmbar sairiam idênticas e a leitura
     * dependeria de lembrar sobre qual ponto o cursor estava.
     */
    acento?: string;
  } = {},
): {
  alvo: AlvoDaDica;
  dica: ReactNode;
} {
  const { lado = "auto", acento } = opcoes;
  const [pos, setPos] = useState<{ x: number; y: number; lado: "esquerda" | "direita" } | null>(null);
  const id = useId();
  const soltar = useRef<(() => void) | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(espera.current), []);

  const abrir = useCallback((el: HTMLElement) => {
    soltar.current?.();
    soltar.current = descreverAlvo(el, texto, id);
    aquecer();
    const r = el.getBoundingClientRect();
    // Largura típica de uma dica curta. Não dá pra medir antes de
    // existir, e medir depois faria o balão pular de lado na cara de
    // quem olha — o palpite decide o lado e o texto é curto por
    // construção (é uma dica, não um parágrafo).
    const FOLGA = 200;
    const resolvido: "esquerda" | "direita" = lado !== "auto"
      ? lado
      : r.left < FOLGA ? "direita" : "esquerda";
    setPos({
      x: resolvido === "esquerda" ? r.left - 10 : r.right + 10,
      y: r.top + r.height / 2,
      lado: resolvido,
    });
  }, [lado, texto, id]);

  const fechar = useCallback(() => {
    soltar.current?.();
    soltar.current = null;
    setPos((p) => { if (p) esfriar(); return null; });
  }, []);
  // Esc dispensa a dica sem tirar o mouse nem o foco do controle.
  useCamada({ aberta: pos !== null, fechar });

  return {
    alvo: {
      // Só o mouse, e só depois de parar em cima (ESPERA_DICA_MS); foco não abre.
      onMouseEnter: (e) => { const el = e.currentTarget; clearTimeout(espera.current); if (dicaQuente()) abrir(el); else espera.current = setTimeout(() => abrir(el), ESPERA_DICA_MS); },
      onMouseLeave: () => { clearTimeout(espera.current); fechar(); },
      onPointerDown: () => { clearTimeout(espera.current); fechar(); },
    },
    dica: pos ? (
      <span
        className="rv-dica rv-dica--fixa"
        // `data-lado="pn"` é o que desloca o balão pra esquerda do
        // ponto medido (translate -100%) — o mesmo atributo que o
        // trilho de facções usa, e a razão de ele existir no CSS.
        data-lado={pos.lado === "esquerda" ? "pn" : undefined}
        role="tooltip"
        id={id}
        style={{ left: pos.x, top: pos.y, ...(acento ? { "--jf-acento": acento, "--dica-cor": acento, color: acento } as React.CSSProperties : {}) }}
      >
        {texto}
      </span>
    ) : null,
  };
}
