/**
 * A FORÇA DO CLIQUE. Todo botão que rola responde a quanto tempo foi segurado.
 *
 * Quem tem a própria mão (o combate, `RollButton`) informa a força. Para os outros, a mesa usa a
 * do último botão solto: assim nenhuma rolagem precisa medir o clique por conta própria. Um botão
 * marcado com `data-rola` ainda acende enquanto é segurado.
 */
import { corDaCarga } from "./ResultadoRolagem";
import { CARGA_MAX_MS } from "./lancamento";

/** Depois disto a rolagem não veio mais daquele clique. */
const VALIDADE_MS = 5000;
let ultima = { forca: 0, em: -Infinity };

/** Força do clique que acabou de pedir a rolagem; 0 quando não houve clique (atalho, texto enviado). */
export const forcaDoUltimoToque = () => (performance.now() - ultima.em < VALIDADE_MS ? ultima.forca : 0);

/** O botão segurado: a cor sobe com a força, anéis saem dele cada vez mais depressa e, cheio, ele treme. */
export function acender(botao: HTMLElement): () => void {
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches, desde = performance.now(), aneis = new Set<HTMLElement>();
  let raf = 0, ultimo = desde;
  const passo = (t: number) => {
    const c = Math.max(0, Math.min(1, (t - desde) / CARGA_MAX_MS)), cor = corDaCarga(c);
    botao.classList.add("na-mao"); botao.classList.toggle("mx", c >= 1);
    botao.style.setProperty("--cg", cor); botao.style.setProperty("--br", `${c * 22}px`);
    if (!calmo && t - ultimo > 700 - 560 * c) {
      ultimo = t;
      const r = botao.getBoundingClientRect(), a = document.createElement("i");
      a.setAttribute("aria-hidden", "true");
      a.style.cssText = `position:fixed;z-index:1000;box-sizing:border-box;pointer-events:none;border:1px solid ${cor};left:${r.left - 2}px;top:${r.top - 2}px;width:${r.width + 4}px;height:${r.height + 4}px`;
      document.body.appendChild(a); aneis.add(a);
      a.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.12,1.5)", opacity: 0 }], { duration: 750 - 370 * c, easing: "ease-out" }).onfinish = () => { a.remove(); aneis.delete(a); };
    }
    raf = requestAnimationFrame(passo);
  };
  passo(desde);
  return () => {
    cancelAnimationFrame(raf);
    for (const a of aneis) a.remove();
    botao.classList.remove("na-mao", "mx"); botao.style.removeProperty("--cg"); botao.style.removeProperty("--br");
  };
}

/** Passa a medir os cliques da página. Devolve como parar. */
export function medirToques(): () => void {
  let desde = 0, apagar: (() => void) | null = null, espera: ReturnType<typeof setTimeout> | undefined;
  const soltar = () => { clearTimeout(espera); apagar?.(); apagar = null; };
  const desce = (e: PointerEvent) => {
    soltar();
    if (e.button !== 0) return;
    desde = performance.now();
    const botao = (e.target as Element | null)?.closest?.<HTMLElement>("[data-rola]");
    // Um toque rápido não pisca: só acende quem segura.
    if (botao && !botao.matches(":disabled")) espera = setTimeout(() => { apagar = acender(botao); }, 120);
  };
  const sobe = (e: PointerEvent) => {
    soltar();
    if (e.button === 0) ultima = { forca: Math.min(1, (performance.now() - desde) / CARGA_MAX_MS), em: performance.now() };
  };
  addEventListener("pointerdown", desce, true); addEventListener("pointerup", sobe, true);
  addEventListener("pointercancel", soltar, true); addEventListener("blur", soltar);
  return () => {
    soltar();
    removeEventListener("pointerdown", desce, true); removeEventListener("pointerup", sobe, true);
    removeEventListener("pointercancel", soltar, true); removeEventListener("blur", soltar);
  };
}
