/**
 * Dados na mão: quem segura um botão de rolar tem os dados girando em volta
 * do próprio token, na tela de todos. Aqui ficam os avisos do botão para a
 * mesa desta tela e o que segue pela rede. Puro: sem `three`, sem DOM.
 */

export interface DadoNaMao { lados: number; cor: string; brasa?: true }
export interface Mao { tokenId: string; dados: DadoNaMao[] }
/** `segura`: apertou, há `ha` ms. `solta`: jogou, com a força. `desiste`: guardou os dados. */
export type GestoDaMao = { t: "segura"; mao: Mao; ha: number } | { t: "solta"; tokenId: string; forca: number } | { t: "desiste"; tokenId: string };

const ouvintes = new Set<(g: GestoDaMao) => void>();
export const avisarDaMao = (g: GestoDaMao): void => { for (const o of [...ouvintes]) o(g); };
export function aoMexerNaMao(o: (g: GestoDaMao) => void): () => void {
  ouvintes.add(o);
  return () => { ouvintes.delete(o); };
}

/** Onde está o token nesta tela, em pixels da janela. `oculto`: os jogadores não o veem. */
export interface LugarDaMao { x: number; y: number; raio: number; oculto?: boolean }
export type OndeEsta = (tokenId: string) => LugarDaMao | null;

/** O que vai pela rede. O lançamento não precisa de aviso: ele chega como rolagem. */
export type AvisoDaMao = { v: 1; campaignId: string; mao:
  | { t: "segura"; tokenId: string; dados: DadoNaMao[]; estilo: string; /** Meia largura e profundidade da arena de quem segura. */ meiaX: number; meiaZ: number; ha: number }
  | { t: "desiste"; tokenId: string } };

const UUID = /^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$/;
const FACES = new Set([4, 6, 8, 10, 12, 20, 100]);
const medida = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 500;

/** Vem da rede e vira desenho na tela de todos: nada entra sem passar por aqui. */
export function validarAvisoDaMao(bruto: unknown, campaignId: string): AvisoDaMao["mao"] | null {
  const p = bruto as Record<string, unknown> | null;
  if (typeof p !== "object" || p === null || p.v !== 1 || p.campaignId !== campaignId) return null;
  const m = p.mao as Record<string, unknown> | null | undefined;
  if (typeof m !== "object" || m === null || typeof m.tokenId !== "string" || !UUID.test(m.tokenId)) return null;
  if (m.t === "desiste") return { t: "desiste", tokenId: m.tokenId };
  if (m.t !== "segura" || !Array.isArray(m.dados) || !m.dados.length || m.dados.length > 60 || !medida(m.meiaX) || !medida(m.meiaZ)) return null;
  const dados: DadoNaMao[] = [];
  for (const d of m.dados as Record<string, unknown>[]) {
    if (typeof d !== "object" || d === null || !FACES.has(d.lados as number) || typeof d.cor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(d.cor)) return null;
    dados.push({ lados: d.lados as number, cor: d.cor, ...(d.brasa === true ? { brasa: true as const } : {}) });
  }
  const ha = typeof m.ha === "number" && m.ha >= 0 && m.ha <= 2000 ? m.ha : 0;
  return { t: "segura", tokenId: m.tokenId, dados, estilo: typeof m.estilo === "string" ? m.estilo : "", meiaX: m.meiaX, meiaZ: m.meiaZ, ha };
}

/** Os dados jogados são os que estavam na mão? */
export const mesmosDados = (mao: readonly DadoNaMao[], jogados: readonly { sides: number }[]): boolean =>
  mao.length === jogados.length && mao.every((d, i) => d.lados === jogados[i].sides);
