/**
 * DICA AQUECIDA — a espera de 600ms vale para a PRIMEIRA dica. Com uma
 * dica aberta, ou fechada há menos de JANELA_MS, passar para o controle
 * do lado mostra a dele na hora (como nos menus e barras de app nativo).
 *
 * O estado mora em `<html data-dica-quente>`, que o CSS das dicas só de
 * CSS também lê (`_design/dica.css`). As dicas por portal avisam por
 * `aquecer`/`esfriar`; as de CSS são percebidas pelo
 * ponteiro (`vigiarDicasCss`, montado uma vez em `SemDicaNativa`).
 */

const JANELA_MS = 400;
/** Quanto o mouse precisa ficar parado em cima antes da primeira dica (igual ao CSS de `dica.css`). */
export const ESPERA_DICA_MS = 600;
let esfriando: ReturnType<typeof setTimeout> | undefined;

export function dicaQuente(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-dica-quente");
}

export function aquecer() {
  clearTimeout(esfriando);
  document.documentElement.setAttribute("data-dica-quente", "");
}

export function esfriar() {
  clearTimeout(esfriando);
  esfriando = setTimeout(() => document.documentElement.removeAttribute("data-dica-quente"), JANELA_MS);
}

const DICAS_CSS = ".rv-dica, .rc-winbtn-dica, .rc-ndesl-dica, .og-dica, .rm-navrail-hint, .rv-menu-item-dica, .rc-tabrail-hint, .ca-dica, .cr-dica, .rv-mk-dica, .fj-campo__tooltip, .rv-rodadas-modo-dica";

/** O controle cuja dica de CSS o ponteiro acende: o pai direto da dica, ou o irmão anterior. */
function gatilhoDe(alvo: EventTarget | null): Element | null {
  let el = alvo instanceof Element ? alvo : null;
  for (let n = 0; el && n < 6; n++, el = el.parentElement) {
    for (const filho of el.children) if (filho.matches(DICAS_CSS)) return el;
    if (el.nextElementSibling?.matches(DICAS_CSS)) return el;
  }
  return null;
}

/**
 * Liga a percepção das dicas de CSS, pelo PONTEIRO (não pelo fim da
 * transição, que não é confiável): parado ESPERA_DICA_MS num controle com
 * dica, aquece; saindo para fora de qualquer um, esfria (JANELA_MS para
 * cruzar o vão até o vizinho). Devolve a função que desliga.
 */
export function vigiarDicasCss(): () => void {
  let atual: Element | null = null;
  let espera: ReturnType<typeof setTimeout> | undefined;
  const sobre = (e: PointerEvent) => {
    const g = gatilhoDe(e.target);
    if (g === atual) return;
    atual = g;
    clearTimeout(espera);
    if (!g) { if (dicaQuente()) esfriar(); return; }
    if (dicaQuente()) aquecer();
    else espera = setTimeout(aquecer, ESPERA_DICA_MS);
  };
  const saiu = (e: PointerEvent) => { if (!e.relatedTarget) { atual = null; clearTimeout(espera); if (dicaQuente()) esfriar(); } };
  document.addEventListener("pointerover", sobre, true);
  document.addEventListener("pointerout", saiu, true);
  return () => {
    clearTimeout(espera);
    document.removeEventListener("pointerover", sobre, true);
    document.removeEventListener("pointerout", saiu, true);
  };
}

/**
 * Para dicas desenhadas por JS num balão só (barra de ferramentas, abas do
 * painel): `abrir` espera ESPERA_DICA_MS na primeira e mostra na hora se a
 * dica já está aberta ou aquecida; `fechar` esconde na hora.
 * `chave` evita reiniciar a espera a cada `pointerover` de um filho do botão.
 */
export function esperaDeDica() {
  let espera: ReturnType<typeof setTimeout> | undefined;
  let pendente: unknown = null;
  let aberta = false;
  const mostrar = (fazer: () => void) => { pendente = null; aberta = true; fazer(); aquecer(); };
  return {
    abrir(chave: unknown, fazer: () => void) {
      if (aberta || dicaQuente()) { clearTimeout(espera); mostrar(fazer); return; }
      if (pendente === chave) return;
      clearTimeout(espera);
      pendente = chave;
      espera = setTimeout(() => mostrar(fazer), ESPERA_DICA_MS);
    },
    fechar(fazer: () => void) {
      clearTimeout(espera);
      pendente = null;
      if (aberta) esfriar();
      aberta = false;
      fazer();
    },
  };
}
