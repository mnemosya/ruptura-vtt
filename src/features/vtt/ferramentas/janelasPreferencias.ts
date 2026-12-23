import { areaUtilDoMapa } from "../shell/AcoesAreaFlutuantes";
/**
 * Onde cada janela de ferramenta ficou — preferência LOCAL, por
 * usuário e campanha.
 *
 * Uma chave só, com um registro por ferramenta, em vez de uma chave
 * por painel: são todas a mesma coisa ("onde deixei esta janela"), e
 * chaves separadas já produziram formatos divergentes (Áreas guardava
 * posição junto com snap; Rodadas guardava junto com "trilha oculta").
 * Aqui a posição é só posição.
 *
 * Mesmas garantias de `areasPreferencias.ts`: leitura tolerante a
 * qualquer coisa que não bata o formato (campo a campo, nunca
 * descartando o conjunto por causa de uma chave nova) e escrita que
 * nunca quebra a mesa se o storage estiver cheio ou desabilitado.
 *
 * O geométrico (âncora padrão e clamp) mora aqui junto por um motivo:
 * são as regras que definem "onde uma janela pode estar", e mantê-las
 * ao lado do que é gravado impede que a posição salva e a posição
 * permitida divirjam.
 */

import type { FerramentaId } from "./controlador";

/**
 * Toda janela que a casca de ferramenta abre — não só as FERRAMENTAS.
 *
 * Camadas, Adicionar token, Configurações da Cena e o Catálogo de
 * Cenas são janelas do mapa sem ferramenta correspondente na barra
 * (não têm modo de cursor, não têm atalho de troca), mas usam a mesma
 * casca e merecem a mesma memória de posição. Amarrar a chave a
 * `FerramentaId` obrigaria a inventar ferramentas falsas só pra elas.
 *
 * `"cena"` e `"cenas"` são janelas DIFERENTES e o plural não é
 * descuido: a primeira configura a cena aberta (nome, local, grade), a
 * segunda é o catálogo da campanha inteira.
 */
export type JanelaId = FerramentaId | "camadas" | "token" | "cena" | "cenas" | "tempo";

export interface PosicaoJanela {
  /** Canto superior esquerdo, relativo ao palco (`.rv-palco`). */
  x: number;
  y: number;
  /**
   * A pessoa já arrastou ESTA janela? Enquanto `false`, ela reancora
   * na barra a cada abertura; a partir do primeiro arrasto, a posição
   * é dela e nunca mais é recalculada sozinha.
   */
  manual: boolean;
}

/** Folga entre a barra de ferramentas (ou o trilho de turnos) e a janela. */
export const GAP_LATERAL = 16;
/**
 * Folga do topo. 74px deixa a janela abaixo do bloco de título da cena
 * (`.rv-cena`, que ocupa o canto superior esquerdo do palco) — abrir
 * colado no topo cobriria o nome da cena.
 */
export const MARGEM_TOPO = 74;
/** Respiro mínimo entre a janela e as bordas do palco no clamp. */
const MARGEM_BORDA = 8;

const VERSAO_SCHEMA = "v1";

export function chaveJanelas(usuarioId: string | null, campaignId: string): string {
  return `rv-janelas:${VERSAO_SCHEMA}:${usuarioId ?? "anon"}:${campaignId}`;
}

/**
 * Posições lembradas SÓ na memória da página: valem enquanto a mesa
 * está aberta e um refresh (ou sair e voltar) as limpa, devolvendo
 * toda janela à âncora padrão ao lado da barra.
 */
const memoria = new Map<string, Record<string, PosicaoJanela>>();

function lerTudo(chave: string): Record<string, PosicaoJanela> {
  return memoria.get(chave) ?? {};
}

/**
 * Posição lembrada de uma janela. `manual: false` (o padrão de quem
 * nunca arrastou) é o sinal para quem chama reancorar em vez de usar
 * `x`/`y` — por isso o retorno nunca é `null`.
 */
export function carregarPosicaoJanela(usuarioId: string | null, campaignId: string, id: JanelaId): PosicaoJanela {
  return lerTudo(chaveJanelas(usuarioId, campaignId))[id] ?? { x: 0, y: MARGEM_TOPO, manual: false };
}

export function salvarPosicaoJanela(usuarioId: string | null, campaignId: string, id: JanelaId, pos: PosicaoJanela): void {
  const chave = chaveJanelas(usuarioId, campaignId);
  memoria.set(chave, { ...lerTudo(chave), [id]: pos });
}

/** Janelas que nascem no meio do mapa; as outras nascem junto do botão que as abriu. */
const JANELAS_NO_MEIO: ReadonlySet<JanelaId> = new Set<JanelaId>(["rodadas", "marcadores", "camadas", "token"]);

/** Meio do mapa à vista, em coordenadas da tela, sem cobrir a barra quando a janela cabe acima dela. */
export function centroDoMapa(largura: number, altura: number): { x: number; y: number } {
  const area = areaUtilDoMapa();
  const palco = document.querySelector(".rv-palco")?.getBoundingClientRect();
  // Recolhido, o painel é só a fileira de abas no canto: não tira largura do mapa.
  const recolhido = document.querySelector('.rv-painel[data-aberto="false"]') !== null;
  const direita = recolhido ? palco?.right ?? window.innerWidth : area.direita;
  const topo = (palco?.top ?? 0) + MARGEM_BORDA;
  const meio = topo + ((palco?.bottom ?? window.innerHeight) - topo - altura) / 2;
  const y = topo + altura <= area.base ? Math.min(meio, area.base - altura) : meio;
  return { x: Math.round((area.esquerda + direita - largura) / 2), y: Math.round(Math.max(topo, y)) };
}

/** Abre no meio do mapa ou junto do comando que chamou a janela, conforme a orientação da barra. */
export function ancoraPadraoJanela(id: JanelaId, janela: HTMLElement | null): { x: number; y: number } {
  if (typeof document === "undefined") return { x: GAP_LATERAL, y: MARGEM_TOPO };
  const palco = document.querySelector(".rv-palco")?.getBoundingClientRect();
  const barra = document.querySelector(".rv-ferramentas")?.getBoundingClientRect();
  if (!palco || !barra) return { x: GAP_LATERAL, y: MARGEM_TOPO };
  const botao = document.querySelector<HTMLElement>(`[data-janela-id="${id}"]`);
  const alvo = botao?.getBoundingClientRect() ?? barra;
  const largura = janela?.offsetWidth ?? 420;
  const altura = janela?.offsetHeight ?? 320;
  if (JANELAS_NO_MEIO.has(id)) {
    const centro = centroDoMapa(largura, altura);
    return { x: centro.x - palco.left, y: centro.y - palco.top };
  }
  if (barra.width > barra.height * 2) {
    return {
      x: alvo.left + alvo.width / 2 - palco.left - largura / 2,
      y: barra.top - palco.top - altura - 12,
    };
  }
  return { x: barra.right - palco.left + GAP_LATERAL, y: MARGEM_TOPO };
}

/**
 * Mantém a janela INTEIRA dentro do palco.
 *
 * "Inteira", e não "com uma faixa do cabeçalho alcançável": a janela
 * tem altura fixa, e o que sobra pra fora do palco é recortado por
 * `overflow: hidden` — o rodapé (ações, listas, encerrar) sumiria sem
 * jeito de rolar até ele. Quando a janela é mais alta que o palco
 * (viewport curto), ela gruda no topo em vez de assumir uma posição
 * negativa que esconderia o cabeçalho.
 */
export function limitarPosicaoJanela(pos: PosicaoJanela, elemento: HTMLElement | null): PosicaoJanela {
  const pai = elemento?.offsetParent as HTMLElement | null;
  const largura = pai?.clientWidth ?? (typeof window === "undefined" ? 1024 : window.innerWidth);
  const altura = pai?.clientHeight ?? (typeof window === "undefined" ? 768 : window.innerHeight);
  // Área útil: o palco menos a barra de ferramentas e o painel lateral,
  // que ficam por cima. Convertida para as coordenadas do pai.
  let esq = MARGEM_BORDA, topo = MARGEM_BORDA, dir = largura - MARGEM_BORDA, base = altura - MARGEM_BORDA;
  if (pai && typeof document !== "undefined") {
    const r = pai.getBoundingClientRect();
    const a = areaUtilDoMapa();
    esq = Math.max(esq, a.esquerda - r.left + MARGEM_BORDA);
    topo = Math.max(topo, a.topo - r.top + MARGEM_BORDA);
    dir = Math.min(dir, a.direita - r.left - MARGEM_BORDA);
    base = Math.min(base, a.base - r.top);
  }
  if (elemento) elemento.style.setProperty("--rv-fp-max-h", `${Math.max(160, base - topo)}px`);
  const larguraJanela = elemento?.offsetWidth ?? 300;
  const alturaJanela = elemento?.offsetHeight ?? 320;
  return {
    x: Math.min(Math.max(pos.x, esq), Math.max(esq, dir - larguraJanela)),
    y: Math.min(Math.max(pos.y, topo), Math.max(topo, base - alturaJanela)),
    manual: pos.manual,
  };
}
