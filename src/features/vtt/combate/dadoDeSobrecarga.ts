/** O Dado de Sobrecarga de quem é magista: rola junto com o Normal e se escolhe com o resultado à vista. Vale para o ataque e para as ações com teste. */

export const BRASA = "#ff8a1f";

/** O dado rolado junto e o que foi feito dele. */
export interface DadoDeSobrecarga { dado: number; estado: "pendente" | "normal" | "usada" }

/** O que cai na mesa: um d10 e, para o magista, o de Sobrecarga. */
export const dadosDoTeste = (magista: boolean | undefined): { lados: number; brasa?: true }[] => [{ lados: 10 }, ...(magista ? [{ lados: 10, brasa: true as const }] : [])];
/** Os mesmos, na mão de quem segura o botão. */
export const maoDoTeste = (cor: string, magista: boolean | undefined) => dadosDoTeste(magista).map((d) => ({ ...d, cor: d.brasa ? BRASA : cor }));

/** Passar do limite pede d4 de Integridade: rola os que o servidor pedir e tenta de novo. */
export async function comD4DeIntegridade<R extends { ok: boolean; precisaD4?: number }>(agir: (d4?: number[]) => Promise<R>, lancar: (dados: { lados: number }[], cor: string, forca: number) => Promise<number[]>, forca: number): Promise<R> {
  const r = await agir();
  return !r.ok && r.precisaD4 ? agir(await lancar(Array.from({ length: r.precisaD4 }, () => ({ lados: 4 })), BRASA, forca)) : r;
}

// ── O par num teste que uma ação do servidor resolve ───────────────

/** Um d10 de teste como a ação recebe: `outro` é o de Sobrecarga, enquanto dá para trocar; `pago`, o recibo de quem trocou. */
export interface ParDoTeste { dado: number; outro?: number | null; pago?: string | null }
/** A troca muda o resultado: quem testa diz com qual dado fica antes de a ação valer. */
export interface Escolha { /** Qual dos dados da ação. */ vez: number; tokenId: string; nome: string; /** Com o Dado Normal. */ de: number; /** Com o de Sobrecarga. */ para: number }
export interface ComEscolha { ok: boolean; erro?: string; escolha?: Escolha; precisaD4?: number }

const face = (d: unknown): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= 10;
/** `muda`: o que o total decide. Sem ele, qualquer total maior já é outro resultado. */
export function aEscolher(par: ParDoTeste, x: { vez?: number; quem: { tokenId: string; nome: string }; soma: number; muda?: (total: number) => unknown }): Escolha | null {
  const { dado, outro } = par;
  if (!face(outro) || outro <= dado) return null;
  const de = dado + x.soma, para = outro + x.soma;
  return x.muda && x.muda(de) === x.muda(para) ? null : { vez: x.vez ?? 0, tokenId: x.quem.tokenId, nome: x.quem.nome, de, para };
}
export const pedirEscolha = (escolha: Escolha): { ok: false; erro: string; escolha: Escolha } => ({ ok: false, erro: "Escolha o dado do teste.", escolha });

/** Separa o que caiu: um d10 por pessoa e, ao lado do de cada magista, o de Sobrecarga dele. */
export function paresDe(quem: readonly boolean[], faces: readonly number[]): ParDoTeste[] {
  let i = 0;
  return quem.map((magista) => ({ dado: faces[i++], ...(magista ? { outro: faces[i++] } : {}) }));
}

/** Chama a ação e, a cada troca que ela devolve, pergunta a quem testa e tenta de novo. O que já foi decidido em `pares` não volta a ser perguntado. */
export async function comEscolhas<R extends ComEscolha>(pares: ParDoTeste[], agir: (pares: ParDoTeste[]) => Promise<R>, perguntar: (e: Escolha) => Promise<string | null>): Promise<R> {
  for (;;) {
    const r = await agir(pares), e = r.ok ? null : r.escolha, par = e && pares[e.vez];
    if (!e || !par || typeof par.outro !== "number") return r;
    const pago = await perguntar(e);
    pares[e.vez] = pago ? { dado: par.outro, pago } : { dado: par.dado };
  }
}
/** Os recibos dos dados trocados: voltam com a ação. */
export const recibosDe = (pares: readonly (ParDoTeste | null | undefined)[]): string[] => pares.flatMap((p) => (p?.pago ? [p.pago] : []));
