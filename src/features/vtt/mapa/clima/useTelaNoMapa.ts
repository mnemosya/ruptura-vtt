"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/** `k` = pixels de tela por unidade do mapa; `x`,`y` = onde a origem do mapa cai na tela. */
export interface CameraDaTela { x: number; y: number; k: number; largura: number; altura: number }
interface Pintor { enquadrar(camera: CameraDaTela): void; parar(): void }

/**
 * Uma tela do tamanho do que está à vista, não o da cena: fica no grupo da
 * câmera, na altura certa entre as camadas, e desfaz a câmera no próprio
 * lugar. Quem move o desenho com o mapa é o pintor. `outras` são as demais
 * telas do mesmo pintor, em outras alturas.
 */
export function useTelaNoMapa<T extends Pintor>(
  criar: (tela: HTMLCanvasElement, svg: SVGSVGElement) => T, pan: { x: number; y: number }, zoom: number, ...outras: RefObject<HTMLCanvasElement | null>[]
) {
  const quadroRef = useRef<SVGForeignObjectElement>(null);
  const pintorRef = useRef<T | null>(null);
  const cameraRef = useRef({ pan, zoom });
  const criarRef = useRef(criar);
  const enquadrarRef = useRef(() => {});

  /** Cobre exatamente o que o SVG mostra, com ou sem sobra nas laterais. */
  useLayoutEffect(() => {
    enquadrarRef.current = () => {
      const embaixo = quadroRef.current, svg = embaixo?.ownerSVGElement;
      if (!embaixo || !svg || !svg.clientWidth || !svg.clientHeight) return;
      const { x, y, width, height } = svg.viewBox.baseVal, { pan: p, zoom: z } = cameraRef.current;
      const s = Math.min(svg.clientWidth / width, svg.clientHeight / height), l = svg.clientWidth / s, a = svg.clientHeight / s;
      const x0 = x + (width - l) / 2, y0 = y + (height - a) / 2;
      for (const quadro of [embaixo, ...outras.map((o) => o.current?.parentElement)]) {
        if (!quadro) continue;
        quadro.setAttribute("transform", `scale(${1 / z}) translate(${-p.x} ${-p.y})`);
        for (const [nome, v] of [["x", x0], ["y", y0], ["width", l], ["height", a]] as const) quadro.setAttribute(nome, String(v));
      }
      pintorRef.current?.enquadrar({ x: (p.x - x0) * s, y: (p.y - y0) * s, k: z * s, largura: svg.clientWidth, altura: svg.clientHeight });
    };
  });

  useLayoutEffect(() => {
    // Cada montagem tem a própria tela: quem sai devolve a placa de vídeo, e tela devolvida não volta.
    const quadro = quadroRef.current!, svg = quadro.ownerSVGElement!, tela = document.createElement("canvas");
    tela.style.cssText = "display:block;width:100%;height:100%";
    tela.setAttribute("aria-hidden", "true");
    quadro.append(tela);
    const pintor = criarRef.current(tela, svg);
    pintorRef.current = pintor;
    const medida = new ResizeObserver(() => enquadrarRef.current());
    medida.observe(svg);
    return () => { medida.disconnect(); pintor.parar(); pintorRef.current = null; tela.remove(); };
  }, []);

  useLayoutEffect(() => {
    cameraRef.current = { pan, zoom };
    enquadrarRef.current();
  }, [pan, zoom]);

  return { quadroRef, pintorRef, enquadrar: enquadrarRef };
}
