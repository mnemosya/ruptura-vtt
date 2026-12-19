"use client";

import { useLayoutEffect, useRef, useState } from "react";

export interface AncoraDoCartao { x: number; y: number; width: number; height: number }

const MARGEM_TELA = 8;

/**
 * Onde o cartão do token ou do objeto pousa: acima da âncora quando cabe,
 * abaixo quando não cabe, e sempre dentro da janela. O cartão é
 * `position: fixed` e vive FORA do `<svg>` de propósito — dentro dele o
 * texto encolheria com o zoom do mapa.
 *
 * MEDIDO, não estimado: o cartão muda de tamanho conforme o que mostra.
 * `refazer` é o que muda esse tamanho.
 */
export function usePosicaoDoCartao(ancora: AncoraDoCartao, seletorAlca: string, refazer: string) {
  const cartaoRef = useRef<HTMLDivElement>(null);
  const [posicao, setPosicao] = useState<{ left: number; top: number; setaX: number; lado: "acima" | "abaixo" } | null>(null);
  useLayoutEffect(() => {
    const el = cartaoRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = Math.min(
      Math.max(MARGEM_TELA, ancora.x + ancora.width / 2 - width / 2),
      window.innerWidth - width - MARGEM_TELA,
    );
    const acima = ancora.y - height - 10;
    const abaixo = ancora.y + ancora.height + 10;

    // O CARTÃO NUNCA FICA EM CIMA DA ALÇA DE ROTAÇÃO.
    //
    // A alça mora além da aresta frontal; quando a peça olha pra cima ela
    // cai exatamente onde o cartão é ancorado. E o cartão é HTML sobre um
    // mapa em SVG, então ele ganha sempre: o `pointerdown` destinado à
    // alça chegava no cartão. Girar com o mouse ficava impossível, e a
    // pressão ainda podia MUDAR um recurso no lugar de girar.
    //
    // A alça é lida do DOM em vez de vir por prop porque só existe uma na
    // tela, e quem precisa dessa informação é só esta conta.
    const alca = document.querySelector(seletorAlca)?.getBoundingClientRect() ?? null;
    const colide = (topo: number) =>
      !!alca && alca.right > left && alca.left < left + width
        && alca.bottom > topo && alca.top < topo + height;

    // Preferência de sempre: acima, se couber na tela. Se o lado
    // preferido bater na alça e o outro não, vai pro outro.
    const acimaCabe = acima > MARGEM_TELA;
    const preferido = acimaCabe ? acima : abaixo;
    const alternativo = acimaCabe ? abaixo : acima;
    const alternativoCabeNaTela = acimaCabe
      ? abaixo + height < window.innerHeight - MARGEM_TELA
      : acima > MARGEM_TELA;
    const top = colide(preferido) && alternativoCabeNaTela && !colide(alternativo) ? alternativo : preferido;
    const setaX = Math.min(Math.max(16, ancora.x + ancora.width / 2 - left), width - 16);

    setPosicao({ left, top, setaX, lado: top === acima ? "acima" : "abaixo" });
  }, [ancora, seletorAlca, refazer]);

  return {
    cartaoRef,
    setaLado: posicao?.lado,
    setaX: posicao?.setaX ?? "50%",
    // Invisível até estar MEDIDO e posicionado: um quadro no canto errado
    // da tela, mesmo que só um, lê como salto.
    estilo: { left: posicao?.left ?? -9999, top: posicao?.top ?? -9999, visibility: posicao ? undefined : "hidden" as const },
  };
}
