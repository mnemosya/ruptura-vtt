"use client";

/**
 * Desliga o balão NATIVO do navegador (`title`) no app inteiro. As dicas
 * da mesa são as próprias (`useDicaPortal`, `useDicaFlutuante`, `.rv-dica`);
 * a do sistema operacional, cinza e atrasada, não é uma delas.
 *
 * Feito num ponto só, na hora em que o ponteiro entra: o navegador lê o
 * atributo depois de uma espera, então tirar no `pointerover` basta. Sobe
 * por todos os ancestrais porque o balão vem do mais próximo que tiver
 * `title`.
 *
 * O texto não se perde para leitor de tela: vira `aria-label` em quem não
 * tem outro nome, ou `aria-description` em quem já tem. A marca
 * `data-titulo` fica no lugar para o CSS que dependia de `[title]`.
 */

import { useEffect } from "react";
import { vigiarDicasCss } from "./dicaQuente";

const MARCA = "data-titulo";

function silenciar(el: Element) {
  const texto = el.getAttribute("title");
  if (texto === null) return;
  // `posto` lembra qual aria-* foi escrito aqui, para atualizar em vez de
  // tratar como nome que o elemento já tinha.
  const posto = el.getAttribute(MARCA);
  el.removeAttribute("title");
  let escrito = "";
  if (texto) {
    const temNome =
      (posto !== "aria-label" && el.hasAttribute("aria-label")) ||
      el.hasAttribute("aria-labelledby") ||
      el.hasAttribute("alt") ||
      Boolean((el as HTMLInputElement).labels?.length) ||
      Boolean(el.textContent?.trim());
    if (!temNome) escrito = "aria-label";
    else if (posto === "aria-description" || !el.hasAttribute("aria-description")) escrito = "aria-description";
    if (escrito) el.setAttribute(escrito, texto);
  }
  el.setAttribute(MARCA, escrito);
}

export function SemDicaNativa() {
  // Dica aquecida: depois da primeira, as vizinhas abrem sem espera.
  useEffect(() => vigiarDicasCss(), []);

  useEffect(() => {
    let caminho: Element[] = [];
    // O React devolve o `title` quando o texto muda com o ponteiro parado
    // em cima (ex.: "Expandir" → "Recolher" depois do clique).
    const observador = new MutationObserver(() => caminho.forEach(silenciar));
    const aoEntrar = (e: PointerEvent) => {
      observador.disconnect();
      caminho = [];
      for (let el = e.target as Element | null; el; el = el.parentElement) {
        caminho.push(el);
        silenciar(el);
        observador.observe(el, { attributes: true, attributeFilter: ["title"] });
      }
    };
    document.addEventListener("pointerover", aoEntrar, true);
    return () => {
      document.removeEventListener("pointerover", aoEntrar, true);
      observador.disconnect();
    };
  }, []);
  return null;
}
