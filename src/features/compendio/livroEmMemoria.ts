/**
 * O livro já lido, guardado enquanto a página está aberta.
 *
 * Fechar o Compêndio desmonta a janela; sem isto, reabrir buscava a lista
 * e o capítulo de novo. O livro publicado é o mesmo em toda campanha, então
 * a guarda é por versão, e a aba do painel, a janela e as dicas da ficha
 * usam a mesma. A lista é conferida de novo depois de `VALIDADE_MS`, por
 * trás do que já está na tela; capítulo editado desde então sai da guarda.
 */

import type { CapituloCompendio } from "@/lib/compendio/tipos";
import { abrirCapituloAction, listarCapitulosAction, textosDoLivroAction } from "./acoes";
import type { LinhaCapitulo, TrechoBuscaLivro } from "./modelo";

type Versao = "1.2" | undefined;

const VALIDADE_MS = 5 * 60_000;

interface Guarda {
  linhas: LinhaCapitulo[] | null;
  lidasEm: number;
  pedidoLinhas: ReturnType<typeof listarCapitulosAction> | null;
  capitulos: Map<string, CapituloCompendio>;
  pedidosCapitulo: Map<string, ReturnType<typeof abrirCapituloAction>>;
  textos: Map<string, TrechoBuscaLivro[]> | undefined;
}

const guardas = new Map<string, Guarda>();

function guardaDe(versao: Versao): Guarda {
  const chave = versao ?? "atual";
  let g = guardas.get(chave);
  if (!g) {
    g = { linhas: null, lidasEm: 0, pedidoLinhas: null, capitulos: new Map(), pedidosCapitulo: new Map(), textos: undefined };
    guardas.set(chave, g);
  }
  return g;
}

/** O que já dá para mostrar no primeiro desenho, sem esperar nada. */
export function livroGuardado(versao?: Versao): Pick<Guarda, "linhas" | "capitulos" | "textos"> {
  const { linhas, capitulos, textos } = guardaDe(versao);
  return { linhas, capitulos: new Map(capitulos), textos };
}

/** Depois de sincronizar: a próxima leitura vem do servidor. */
export function esquecerLivro(): void {
  guardas.clear();
}

export async function lerLinhas(campaignId: string | null, versao?: Versao): ReturnType<typeof listarCapitulosAction> {
  const g = guardaDe(versao);
  if (g.linhas && Date.now() - g.lidasEm < VALIDADE_MS) return { ok: true, dados: g.linhas };
  g.pedidoLinhas ??= listarCapitulosAction(campaignId, versao)
    .then((r) => {
      if (!r.ok || !r.dados) return r;
      g.lidasEm = Date.now();
      // Nada mudou: devolve a MESMA lista, para quem está lendo não perder o lugar.
      if (g.linhas && JSON.stringify(g.linhas) === JSON.stringify(r.dados)) return { ok: true as const, dados: g.linhas };
      const antes = new Map(g.linhas?.map((l) => [l.pageId, l.editadoEm]));
      for (const l of r.dados) if (antes.has(l.pageId) && antes.get(l.pageId) !== l.editadoEm) g.capitulos.delete(l.pageId);
      if (g.linhas) g.textos = undefined;
      g.linhas = r.dados;
      return r;
    })
    .finally(() => { g.pedidoLinhas = null; });
  return g.pedidoLinhas;
}

export async function lerCapitulo(campaignId: string | null, pageId: string, versao?: Versao): ReturnType<typeof abrirCapituloAction> {
  const g = guardaDe(versao);
  const guardado = g.capitulos.get(pageId);
  if (guardado) return { ok: true, dados: guardado };
  let pedido = g.pedidosCapitulo.get(pageId);
  if (!pedido) {
    pedido = abrirCapituloAction(campaignId, pageId, versao)
      .then((r) => {
        if (r.ok && r.dados) g.capitulos.set(pageId, r.dados);
        return r;
      })
      .finally(() => { g.pedidosCapitulo.delete(pageId); });
    g.pedidosCapitulo.set(pageId, pedido);
  }
  return pedido;
}

export async function lerTextos(campaignId: string | null, versao?: Versao): Promise<Map<string, TrechoBuscaLivro[]> | undefined> {
  const g = guardaDe(versao);
  if (g.textos) return g.textos;
  const r = await textosDoLivroAction(campaignId, versao);
  if (r.ok && r.dados) g.textos = new Map(r.dados);
  return g.textos;
}
