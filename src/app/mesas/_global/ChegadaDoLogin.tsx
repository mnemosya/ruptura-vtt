"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

const MARCA = "ruptura:chegada";

/**
 * Acende o véu ANTES da primeira pintura na carga completa (o login chega
 * por `location.assign`). Só pelo efeito, a área pintava sem o véu, depois
 * ele ligava: o fundo pulava de escala e a entrada da casca recomeçava.
 * Roda no parse do HTML, logo depois do véu, e não apaga a marca: o efeito
 * abaixo continua dono do `removeItem` e da hora de desligar.
 */
const ACENDE_NO_PARSE = `try{if(sessionStorage.getItem(${JSON.stringify(MARCA)})&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.getElementById("v1-chegada").setAttribute("data-ativa","")}catch(e){}`;

const semInscricao = () => () => {};

/** Continua a transição do login antes da pintura, inclusive na navegação cliente. */
export function ChegadaDoLogin() {
  const veuRef = useRef<HTMLDivElement>(null);
  const chegadaRef = useRef<boolean | null>(null);
  // O <script> só existe no HTML do servidor e na hidratação dele. Montado
  // pelo cliente (navegação vinda da mesa) ele não rodaria, e o React avisa
  // de script criado no cliente; ali o efeito já resolve antes da pintura.
  const doServidor = useSyncExternalStore(semInscricao, () => false, () => true);

  useLayoutEffect(() => {
    if (chegadaRef.current === null) {
      chegadaRef.current = false;
      try {
        chegadaRef.current = Boolean(sessionStorage.getItem(MARCA));
        sessionStorage.removeItem(MARCA);
      } catch {
        // Sem armazenamento, a área abre sem a transição.
      }
    }

    const veu = veuRef.current;
    if (!chegadaRef.current || !veu || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Na carga completa o script já acendeu (repetir não reinicia nada);
    // na navegação cliente é aqui que acende.
    veu.setAttribute("data-ativa", "");
    // Duração casada com `.v1-chegada` em areaV1.css.
    const timer = window.setTimeout(() => veu.removeAttribute("data-ativa"), 1700);
    return () => {
      window.clearTimeout(timer);
      veu.removeAttribute("data-ativa");
    };
  }, []);

  return (
    <>
      {/* `suppressHydrationWarning`: o `data-ativa` posto pelo script não está nas props. */}
      <div ref={veuRef} id="v1-chegada" className="v1-chegada" aria-hidden="true" suppressHydrationWarning>
        <span className="v1-chegada-ponto" />
        ENTRANDO NA MALHA
      </div>
      {doServidor && <script dangerouslySetInnerHTML={{ __html: ACENDE_NO_PARSE }} />}
    </>
  );
}
