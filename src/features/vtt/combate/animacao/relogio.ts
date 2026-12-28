/** O tempo das cenas: as paradas do quadro e a vez de cada uma. Puro. */

import { type CenaMontada, ETIQUETA_FICA, ETIQUETA_SOME, etiquetaEm, type LinhaMontada } from "./motor";

/** O quadro para em `em` segundos da cena por `dura` segundos. */
export interface Parada { em: number; dura: number }

/** Do tempo corrido desde o começo ao da cena. `paradas` na ordem em que acontecem; `inicio` é antes de 0 quando a arma se prepara. */
export function tempoDaCena(corrido: number, paradas: readonly Parada[] = [], inicio = 0): number {
  let s = corrido + inicio;
  for (const p of paradas) { if (s <= p.em) break; s = Math.max(p.em, s - p.dura); }
  return s;
}
/** O contrário: quanto tempo corre até a cena chegar em `s`. */
export const corridoAte = (s: number, paradas: readonly Parada[] = [], inicio = 0): number => paradas.reduce((t, p) => (p.em < s ? t + p.dura : t), s - inicio);
const ate = (m: CenaMontada, s: number): number => corridoAte(s, m.paradas, m.inicio);

export interface NoAr {
  m: CenaMontada;
  /** O instante da cena. */ s: number;
  /** O relógio desde o começo dela, com as paradas. */ corrido: number;
  /** Como está a etiqueta desta linha. Sai antes da hora se outra cena pede o mesmo alvo. */
  etiqueta: (l: LinhaMontada, /** A da condição entra depois da do golpe e sai com ela. */ desde?: number) => ReturnType<typeof etiquetaEm>;
}

/**
 * Quem toca e quando, em segundos. Dois ataques no mesmo corpo entram um
 * depois do outro; com mais de um esperando o mesmo alvo, só o último toca.
 */
export function criarFila() {
  let vezes: { m: CenaMontada; ini: number }[] = [];
  const alvos = (m: CenaMontada) => m.linhas.map((l) => l.alvo.id), corpos = (m: CenaMontada) => [...alvos(m), ...(m.cena.de ? [m.cena.de.id] : [])];
  const dividem = (a: readonly string[], b: readonly string[]) => a.some((x) => b.includes(x));
  return {
    por(m: CenaMontada, agora: number) {
      vezes = vezes.filter((v) => v.m.cena.id !== m.cena.id && (v.ini <= agora || !dividem(alvos(v.m), alvos(m))));
      const ini = vezes.reduce((t, v) => (dividem(corpos(v.m), corpos(m)) ? Math.max(t, v.ini + ate(v.m, v.m.assenta)) : t), agora);
      vezes.push({ m, ini });
    },
    tirar(id: string) { vezes = vezes.filter((v) => v.m.cena.id !== id); },
    limpar() { vezes = []; },
    vazia: () => !vezes.length,
    /** O que está no ar agora; o que acabou sai da fila. */
    noAr(agora: number): NoAr[] {
      vezes = vezes.filter((v) => agora < v.ini + ate(v.m, v.m.fim));
      return vezes.filter((v) => agora >= v.ini).map(({ m, ini }) => ({
        m, s: tempoDaCena(agora - ini, m.paradas, m.inicio), corrido: agora - ini,
        etiqueta(l, desde = l.tiros[0].t1) {
          const impacto = ini + ate(m, l.tiros[0].t1), corte = Math.min(...vezes.filter((w) => w.ini > ini && alvos(w.m).includes(l.alvo.id)).map((w) => w.ini));
          const depois = ate(m, desde) - ate(m, l.tiros[0].t1);
          return etiquetaEm(agora - impacto - depois, Math.min(ETIQUETA_FICA, corte - impacto - ETIQUETA_SOME) - depois);
        },
      }));
    },
  };
}
export type Fila = ReturnType<typeof criarFila>;
