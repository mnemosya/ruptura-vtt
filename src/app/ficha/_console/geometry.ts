/**
 * Geometria da janela do Console — helpers puros, sem React e sem DOM,
 * para poderem ser testados isoladamente (`tests/unit/test-console.ts`).
 *
 * A janela é posicionada em coordenadas de viewport (x/y = canto
 * superior esquerdo). O arraste nunca pode jogá-la inteiramente para
 * fora da tela: a topbar precisa continuar alcançável, então o clamp é
 * feito sobre uma faixa mínima visível, não sobre o retângulo todo.
 */

export interface Geometry {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Viewport {
  w: number;
  h: number;
}

/** Retângulo livre entre os controles da mesa, em coordenadas da viewport. */
export interface AreaUtil {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Reserva o espaço ocupado pelos controles que flutuam sobre o mapa. */
export function areaLivreDaMesa(vp: Viewport, mesa: AreaUtil, ferramentas?: AreaUtil, painel?: AreaUtil): AreaUtil {
  let esquerda = Math.max(0, mesa.x);
  let direita = Math.min(vp.w, mesa.x + mesa.w, painel?.x ?? vp.w);
  let topo = Math.max(0, mesa.y);
  let base = Math.min(vp.h, mesa.y + mesa.h);
  if (ferramentas) {
    const distancias = [
      ferramentas.x - mesa.x,
      mesa.x + mesa.w - ferramentas.x - ferramentas.w,
      ferramentas.y - mesa.y,
      mesa.y + mesa.h - ferramentas.y - ferramentas.h,
    ];
    const lado = distancias.indexOf(Math.min(...distancias));
    if (lado === 0) esquerda = Math.max(esquerda, ferramentas.x + ferramentas.w);
    if (lado === 1) direita = Math.min(direita, ferramentas.x);
    if (lado === 2) topo = Math.max(topo, ferramentas.y + ferramentas.h);
    if (lado === 3) base = Math.min(base, ferramentas.y);
  }
  return { x: esquerda, y: topo, w: Math.max(0, direita - esquerda), h: Math.max(0, base - topo) };
}

/**
 * Tamanho mínimo da janela (spec §1): abaixo disso o conteúdo rola
 * (ver `.rc-grid` em console.css, que tem seu próprio `min-width` e
 * `.rc-body { overflow: auto }` pra rolar horizontalmente).
 *
 * 296 = largura da coluna 1 (268px) + 12px + 16px de folga pro
 * padding de `.rc-body` (console.css) — sem essa folga a coluna 1
 * aparecia cortada assim que a janela batia no mínimo. Baixo de
 * propósito pra permitir testar o breakpoint de largura mín/máx da
 * coluna 2 encolhendo a janela de verdade, em vez de travar bem antes
 * disso.
 */
export const MIN_W = 296;
/**
 * Piso de segurança pra altura — só entra em jogo antes da coluna 1
 * ser medida (primeiro paint) ou se a medição falhar por algum
 * motivo. A altura "de verdade" é dinâmica: `ConsoleWindow` mede a
 * altura natural da coluna 1 (`.rc-aside`, que parou de esticar pro
 * tamanho da linha do grid — ver `align-self: start` em
 * `.rc-aside`) e passa como teto/alvo pras funções abaixo via o
 * parâmetro opcional `alturaMaxima`. Equipamentos, mais alto, rola
 * por dentro (`.rc-tabpanel { overflow: auto }`) em vez de esticar a
 * janela — é o que evita a janela ficando enorme em telas pequenas.
 */
export const MIN_H = 480;

/** Faixa da janela que precisa continuar dentro da viewport ao arrastar. */
const MARGEM_VISIVEL_X = 180;
const MARGEM_VISIVEL_Y = 44;

/** Recuo da janela maximizada em relação às bordas da área útil. */
export const INSET_MAXIMIZADO = 12;

/**
 * Largura do trilho de abas (spec "JANELA CONSOLE" — `.rc-tabrail`,
 * 61px: abas quadradas de 44px + 8px de cada lado + 1px de borda). Desde que o trilho virou IRMÃO de `.rc-window` (fora do
 * conteúdo interno, sempre visível), a largura total visível da janela
 * é `w + TABLIST_W`, não só `w` — sem descontar isso aqui, maximizar
 * ou arrastar o resize até o fim empurrava o trilho pra fora da
 * viewport (cortado do lado direito).
 */
export const TABLIST_W = 61;

/**
 * Soma de tudo que fica ACIMA/ABAIXO da coluna 1 na vertical, dentro
 * da janela — topbar (44) + borda+padding de `.rc-window` (1+1 * 2 =
 * 4) + padding de `.rc-body` (16 * 2 = 32). É o que converte "altura
 * medida da coluna 1" em "altura de janela equivalente" — ver
 * `registrarAlturaColuna1` em `useConsoleWindow.ts`.
 */
export const CHROME_VERTICAL = 44 + 4 + 32;

/**
 * Igual a `CHROME_VERTICAL`, mas pra largura — borda+padding de
 * `.rc-window` (4) + padding horizontal de `.rc-body` (32). NÃO inclui
 * `TABLIST_W`: o trilho fica fora de `.rc-window`, então quem soma o
 * trilho é só quem precisa da largura TOTAL visível (maximizar/resize
 * pela direita), não a conversão "largura do grid → largura da
 * janela".
 */
export const CHROME_HORIZONTAL = 4 + 32;

/** Frações de viewport usadas só no abrir (spec: não temos porquê
 * encostar nas bordas da tela quando o conteúdo é menor que isso). */
const LARGURA_INICIAL_VW = 0.86;
const ALTURA_INICIAL_VH = 0.9;

/**
 * Tamanho com que o Console NASCE. `LARGURA_INICIAL_MAX` é a largura
 * da JANELA (sem a tabrail) — só o teto de abertura, não um limite: o
 * usuário pode arrastar ou maximizar além disso. A legibilidade da
 * prosa é garantida pelo `max-width` de `.rc-prosa`, não travando a
 * janela.
 *
 * `ALTURA_INICIAL_FALLBACK` é só o valor de PARTIDA — some assim que a
 * altura natural do conteúdo da aba ativa é medida.
 */
export const LARGURA_INICIAL_MAX = 880;
export const ALTURA_INICIAL_FALLBACK = 726;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Teto de um eixo = a MENOR entre uma fração do viewport e o "tamanho
 * natural do conteúdo" (quando informado). É o mesmo cálculo usado
 * tanto pra abrir a janela quanto pra sincronizar depois (ver
 * `useConsoleWindow.ts`) — um só lugar pra essa fórmula evita o bug
 * que motivou esse comentário: o efeito de sincronização já tinha
 * ficado, numa versão anterior, só com o teto de CONTEÚDO e sem o de
 * VIEWPORT, então numa tela pequena com coluna 1 naturalmente alta a
 * janela era empurrada pra mais alta que a própria tela.
 */
function tetoDeEixo(valorViewport: number, fracao: number, conteudoMaximo: number | undefined, minimo: number): number {
  const tetoViewport = Math.round(valorViewport * fracao);
  const teto = conteudoMaximo == null ? tetoViewport : Math.min(tetoViewport, Math.max(minimo, conteudoMaximo));
  return Math.max(minimo, teto);
}

/**
 * Geometria inicial fora do VTT: próxima da proporção do wireframe
 * (~86vw × 90vh), respeitando os mínimos e ancorada perto do topo.
 * Em viewports menores que o
 * mínimo a janela fica no tamanho mínimo — o conteúdo é que rola.
 *
 * `alturaMaxima`/`larguraMaxima`, quando informadas (medidas da coluna
 * 1 e do `.rc-grid`, + chrome), viram um TETO adicional — a janela não
 * abre maior que o conteúdo natural dela, mesmo em telas grandes onde
 * a fração de viewport sozinha daria uma janela bem maior. Mas o teto
 * de VIEWPORT continua valendo mesmo quando o conteúdo pede mais —
 * numa tela pequena a janela não estica além da tela só porque a
 * coluna 1 (que não encolhe) pede mais espaço do que cabe.
 */
export function geometriaInicial(vp: Viewport, alturaMaxima?: number, larguraMaxima?: number): Geometry {
  const w = tetoDeEixo(vp.w, LARGURA_INICIAL_VW, larguraMaxima, MIN_W);
  const h = tetoDeEixo(vp.h, ALTURA_INICIAL_VH, alturaMaxima, MIN_H);
  return { w, h, ...ancoraSuperiorEsquerda(vp, w, h) };
}

/** Folga entre a janela e o trilho da esquerda — a mesma das janelas de ferramenta do VTT. */
const GAP_TRILHO = 16;
/** Folga do topo, também a das janelas de ferramenta. */
const MARGEM_TOPO = 74;

/** Posição original da janela fora do VTT. */
function ancoraSuperiorEsquerda(vp: Viewport, w: number, h: number): { x: number; y: number } {
  const trilho = typeof document === "undefined"
    ? null
    : document.querySelector(".rv-ferramentas") ?? document.querySelector(".rm-shell-rail");
  const borda = trilho ? trilho.getBoundingClientRect().right : 0;
  return {
    x: Math.max(GAP_TRILHO, Math.min(Math.round(borda + GAP_TRILHO), vp.w - w - GAP_TRILHO)),
    y: Math.max(GAP_TRILHO, Math.min(MARGEM_TOPO, vp.h - h - GAP_TRILHO)),
  };
}

/** Abre o Console na altura máxima do viewport, com a largura original. */
export function geometriaFlutuante(vp: Viewport, area: AreaUtil, larguraMaxima?: number): Geometry {
  const natural = geometriaInicial(vp, undefined, larguraMaxima);
  const larguraTotal = natural.w + TABLIST_W;
  return {
    ...natural,
    h: Math.max(1, vp.h - 32),
    x: Math.max(16, Math.min(Math.round(area.x + (area.w - larguraTotal) / 2), vp.w - larguraTotal - 16)),
    y: 16,
  };
}

/**
 * Mantém a janela alcançável depois de arrastar ou de a viewport mudar
 * de tamanho. Permite que ela saia parcialmente da tela (comportamento
 * normal de janela), mas nunca por completo.
 */
/**
 * De que LADO da janela o trilho de abas fica — direita por padrão,
 * esquerda quando a janela foi arrastada pra tão perto da borda
 * direita que o trilho sairia da tela.
 *
 * O trilho é irmão da janela e some junto com ela: arrastar a janela
 * pra fora pela direita (o que `limitarPosicao` permite, e deve
 * permitir — só uma faixa precisa continuar visível) levava as abas
 * embora primeiro, porque elas ficam do lado de FORA da borda direita.
 * As abas são a navegação do Console: perdê-las é perder o acesso ao
 * conteúdo, não só um pedaço de desenho.
 *
 * A DIREITA é o lado natural e o trilho volta pra lá assim que couber
 * de novo — a esquerda é exceção enquanto dura, não um segundo estado
 * que gruda. Por isso a função é SEM MEMÓRIA: o lado é sempre
 * calculado da geometria atual, e não existe como ficar "preso" na
 * esquerda depois que a janela voltou pro meio da tela.
 *
 * Quando não cabe de nenhum dos dois lados (janela mais larga que a
 * viewport), fica na direita: a esquerda não resolveria nada e trocar
 * de lado sem ganho só embaralha a tela.
 */
export type LadoTrilho = "direita" | "esquerda";

export function ladoDoTrilho(geo: Geometry, vp: Viewport): LadoTrilho {
  const cabeDireita = geo.x + geo.w + TABLIST_W <= vp.w;
  if (cabeDireita) return "direita";
  const cabeEsquerda = geo.x - TABLIST_W >= 0;
  return cabeEsquerda ? "esquerda" : "direita";
}

export function limitarPosicao(geo: Geometry, vp: Viewport): Geometry {
  const minX = -(geo.w - MARGEM_VISIVEL_X);
  const maxX = vp.w - MARGEM_VISIVEL_X;
  // A topbar nunca pode subir acima do topo da viewport.
  const minY = 0;
  const maxY = vp.h - MARGEM_VISIVEL_Y;
  return { ...geo, x: clamp(geo.x, minX, maxX), y: clamp(geo.y, minY, maxY) };
}

/**
 * Redimensionamento pelo canto inferior DIREITO: a borda esquerda (x)
 * e o topo (y) não se mexem. Respeita os mínimos e não deixa a janela
 * crescer além da viewport a partir da posição atual. Não há teto de
 * conteúdo aqui: arrastar a alça é pedir espaço de propósito.
 */
export function redimensionar(
  geo: Geometry,
  larguraAlvo: number,
  alturaAlvo: number,
  vp: Viewport,
): Geometry {
  const maxW = Math.max(MIN_W, vp.w - geo.x - TABLIST_W);
  const maxH = Math.max(MIN_H, vp.h - geo.y);
  return {
    ...geo,
    w: clamp(Math.round(larguraAlvo), MIN_W, maxW),
    h: clamp(Math.round(alturaAlvo), MIN_H, maxH),
  };
}

/**
 * Redimensionamento pelo canto inferior ESQUERDO: espelhado do de
 * cima — quem não se mexe é a borda DIREITA (`geo.x + geo.w`) e o
 * topo (y); arrastar pra esquerda cresce a largura pela ESQUERDA (x
 * diminui). Sem o desconto de `TABLIST_W` no teto de largura: o
 * trilho fica na borda direita, que aqui é a âncora fixa — não se
 * move nesse resize, então não tem por que descontar.
 */
export function redimensionarPelaEsquerda(
  geo: Geometry,
  larguraAlvo: number,
  alturaAlvo: number,
  vp: Viewport,
): Geometry {
  const bordaDireita = geo.x + geo.w;
  const maxW = Math.max(MIN_W, bordaDireita);
  const maxH = Math.max(MIN_H, vp.h - geo.y);
  const w = clamp(Math.round(larguraAlvo), MIN_W, maxW);
  const h = clamp(Math.round(alturaAlvo), MIN_H, maxH);
  return { x: bordaDireita - w, y: geo.y, w, h };
}

/**
 * Área útil ocupada ao maximizar (com o inset visual da spec §1).
 * Maximizar é ocupar a tela — sem teto de conteúdo.
 */
export function geometriaMaximizada(vp: Viewport): Geometry {
  // No modo maximizado, caber na tela prevalece sobre o piso da janela
  // flutuante: o conteúdo já tem rolagem própria nas telas estreitas.
  const h = Math.max(1, vp.h - INSET_MAXIMIZADO * 2);
  const w = Math.max(1, vp.w - INSET_MAXIMIZADO * 2 - TABLIST_W);
  return {
    x: INSET_MAXIMIZADO,
    y: INSET_MAXIMIZADO,
    w,
    h,
  };
}
