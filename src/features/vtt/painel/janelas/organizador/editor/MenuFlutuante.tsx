"use client";

/**
 * Caixa dos menus do editor (`/`, `@` e o menu do bloco), com o movimento deles.
 *
 * - Abre crescendo do canto junto ao texto; fecha numa cópia que some, para o
 *   menu de verdade sair na hora.
 * - Quando `chave` muda (a busca), as linhas com `data-linha` que ficaram
 *   deslizam, as novas surgem, as que saíram somem onde estavam e a altura
 *   acompanha.
 *
 * É classe porque só `getSnapshotBeforeUpdate` mede a tela antes da troca, com
 * as linhas onde estão de fato, mesmo no meio do movimento anterior.
 */

import { Component, createRef, type HTMLAttributes } from "react";
import { MOLA, SAIDA, SUAVE, VOLTA, copiaQueSome, parado } from "./movimento";

interface Antes { alto: number; linhas: Map<string, { el: HTMLElement; topo: number; alto: number }> }

type Props = HTMLAttributes<HTMLDivElement> & {
  /** O que foi digitado: trocar anima a lista. */
  chave?: string;
  /** Recebe o foco ao abrir. */
  focar?: boolean;
  "data-testid"?: string;
};

export class MenuFlutuante extends Component<Props> {
  private caixa = createRef<HTMLDivElement>();
  private el: HTMLDivElement | null = null;
  private emCurso: Animation[] = [];

  private linhas() {
    return [...(this.el?.querySelectorAll<HTMLElement>("[data-linha]:not([data-saindo])") ?? [])];
  }

  private medir(): Antes {
    const el = this.el!, base = el.getBoundingClientRect().top;
    return {
      alto: el.offsetHeight,
      linhas: new Map(this.linhas().map((l) => [l.dataset.linha!, { el: l, topo: l.getBoundingClientRect().top - base, alto: l.offsetHeight }])),
    };
  }

  componentDidMount() {
    this.el = this.caixa.current;
    if (this.props.focar) this.el?.focus({ preventScroll: true });
    if (!parado()) {
      this.el?.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, offset: .6 }, { opacity: 1, transform: "none" }], { duration: 200, easing: MOLA });
    }
  }

  getSnapshotBeforeUpdate(prev: Props): Antes | null {
    return prev.chave === this.props.chave || !this.el || parado() ? null : this.medir();
  }

  componentDidUpdate(_p: Props, _s: unknown, antes: Antes | null) {
    const el = this.el;
    if (!antes || !el) return;
    this.emCurso.forEach((a) => a.cancel());
    el.querySelectorAll("[data-saindo]").forEach((x) => x.remove());
    const depois = this.medir();
    const mover = { duration: 180, easing: SUAVE };
    this.emCurso = [];
    depois.linhas.forEach(({ el: linha, topo }, id) => {
      const era = antes.linhas.get(id);
      if (!era) this.emCurso.push(linha.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: 60, fill: "backwards", easing: SAIDA }));
      else if (Math.abs(era.topo - topo) > .5) this.emCurso.push(linha.animate([{ transform: `translateY(${era.topo - topo}px)` }, { transform: "none" }], mover));
    });
    antes.linhas.forEach((era, id) => {
      if (depois.linhas.has(id) || era.topo > antes.alto || era.topo + era.alto < 0) return;
      const copia = copiaQueSome(era.el, el, [{ opacity: 1 }, { opacity: 0 }], 96, SAIDA);
      const estilo = getComputedStyle(el);
      Object.assign(copia.style, { position: "absolute", left: estilo.paddingLeft, right: estilo.paddingRight, width: "auto", margin: "0", top: `${era.topo + el.scrollTop - el.clientTop}px` });
    });
    // Sem a rolagem no meio do caminho: a barra piscaria enquanto a altura muda.
    if (Math.abs(antes.alto - depois.alto) > .5) {
      this.emCurso.push(el.animate([{ height: `${antes.alto}px`, overflow: "hidden" }, { height: `${depois.alto}px`, overflow: "hidden" }], mover));
    }
  }

  componentWillUnmount() {
    const el = this.el, pai = el?.parentElement;
    if (!el || !pai || parado()) return;
    const rolagem = el.scrollTop;
    // O React ainda vai tirar o menu. No modo estrito ele só simula, e aí não há o que fechar.
    queueMicrotask(() => {
      if (el.isConnected || !pai.isConnected) return;
      const copia = copiaQueSome(el, pai, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.98)" }], 140, VOLTA);
      copia.scrollTop = rolagem;
    });
  }

  render() {
    const { chave: _chave, focar: _focar, ...resto } = this.props;
    return <div ref={this.caixa} {...resto} />;
  }
}
