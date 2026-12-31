"use client";

/**
 * Dica PADRÃO do VTT (`.rv-dica`: etiqueta em caixa alta, fio e espinha
 * de acento) para controles que vivem dentro de JANELAS.
 *
 * `useDicaFlutuante` (`_shell/DicaFlutuante`) posiciona com
 * `position: fixed` no próprio lugar — e dentro de `.pn-jan` isso não
 * vale: a janela cria um novo referencial para `fixed`, e a dica ia
 * parar longe do botão. Aqui ela sai por PORTAL para o `body`, medida
 * a partir do alvo, e abre ACIMA dele, centrada (ou abaixo, ou à
 * direita, centrada na altura — `lado`).
 */

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { aquecer, dicaQuente, esfriar, ESPERA_DICA_MS } from "@/components/ui/dicaQuente";
import { useCamada } from "@/hooks/camadas";

/**
 * Liga a dica ao controle por `aria-describedby` enquanto ela está
 * aberta, a menos que o texto repita o nome que o controle já tem (o
 * leitor de tela leria duas vezes) ou que quem chama já descreva o
 * controle por conta própria.
 * Devolve quem desfaz a ligação.
 */
export { ESPERA_DICA_MS } from "@/components/ui/dicaQuente";

export function descreverAlvo(el: HTMLElement, texto: ReactNode, id: string): (() => void) | null {
  if (el.hasAttribute("aria-describedby")) return null;
  if (typeof texto === "string") {
    const limpar = (t: string) => t.replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");
    const nome = el.getAttribute("aria-label") ?? el.textContent ?? "";
    if (limpar(texto) === limpar(nome)) return null;
  }
  el.setAttribute("aria-describedby", id);
  return () => {
    if (el.getAttribute("aria-describedby") === id) el.removeAttribute("aria-describedby");
  };
}

export function useDicaPortal(texto: ReactNode, opcoes: { lado?: "acima" | "abaixo" | "direita"; /** Uma frase, e não uma etiqueta em caixa alta. */ frase?: boolean; /** Acima ou abaixo, começa onde o alvo começa, em vez de centrada. */ noInicio?: boolean } = {}): {
  alvo: {
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => void;
    onMouseLeave: () => void;
    onPointerDown: () => void;
  };
  dica: ReactNode;
} {
  const lado = opcoes.lado ?? "acima", noInicio = opcoes.noInicio === true;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  // Desvio para a dica não sair da tela (o painel encosta na borda direita).
  const [desvio, setDesvio] = useState(0);
  const balao = useRef<HTMLSpanElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const el = balao.current;
    if (!pos || !el) { setDesvio(0); return; }
    const r = el.getBoundingClientRect();
    const margem = 8;
    const sobra = r.left - desvio;
    const direita = r.right - desvio;
    setDesvio(direita > window.innerWidth - margem ? window.innerWidth - margem - direita : sobra < margem ? margem - sobra : 0);
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps
  const soltar = useRef<(() => void) | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(espera.current), []);
  const abrir = useCallback((el: HTMLElement) => {
    soltar.current?.();
    soltar.current = descreverAlvo(el, texto, id);
    aquecer();
    const r = el.getBoundingClientRect();
    setPos(lado === "direita"
      ? { x: r.right, y: r.top + r.height / 2 }
      : { x: noInicio ? r.left : r.left + r.width / 2, y: lado === "acima" ? r.top : r.bottom });
  }, [lado, noInicio, texto, id]);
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
    dica: pos && typeof document !== "undefined"
      ? createPortal(
          <span className="rv-dica-portal">
            <span
              className={opcoes.frase ? "rv-dica-frase" : "rv-dica rv-dica--portal"}
              data-lado={lado}
              data-no-inicio={noInicio || undefined}
              role="tooltip"
              id={id}
              ref={balao}
              style={{ left: pos.x + desvio, top: pos.y }}
            >
              {texto}
            </span>
          </span>,
          document.body,
        )
      : null,
  };
}
