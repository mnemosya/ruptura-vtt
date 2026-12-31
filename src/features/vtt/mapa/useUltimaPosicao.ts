"use client";

/**
 * Guarda, para cada par de olhos, onde os inimigos foram vistos pela última
 * vez (`dominio/ultimaPosicao.ts`). O jogador tem um par só, o dos próprios
 * personagens; o narrador tem um por personagem.
 *
 * As marcas ficam neste navegador, por cena: recarregar a página não apaga
 * o que o jogador viu.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { METRO } from "../dominio/luz";
import { acompanhar, type AlvoAcompanhado, type Marca, marcasDaMesa, marcasDeJson, type Memoria, MEMORIA_VAZIA } from "../dominio/ultimaPosicao";
import type { P } from "../dominio/visao";

export type AlvoNaCena = Omit<AlvoAcompanhado, "visto">;
export interface Observador {
  id: string;
  veToken: (t: AlvoNaCena) => boolean;
  vePonto: (p: P) => boolean;
}
export interface CenaObservada { observadores: readonly Observador[]; alvos: readonly AlvoNaCena[]; portas: readonly P[] }

/** Depois de soltar, quanto esperar o token chegar aonde a mão estava. */
const ESPERA_SOLTAR_MS = 2500;
const SEM_MARCAS: readonly Marca[] = [];
const iguais = (a: readonly Marca[], b: readonly Marca[]) => a.length === b.length && a.every((m, i) => m === b[i]);

export function useUltimaPosicao(chave: string | null, cena: CenaObservada | null, versaoEsquecida: number) {
  const memorias = useRef(new Map<string, Memoria>());
  const cenaRef = useRef(cena), chaveRef = useRef<string | null>(null), esquecidaRef = useRef(versaoEsquecida);
  const mao = useRef<{ lugares: ReadonlyMap<string, P>; solta: number | null } | null>(null);
  const [marcas, setMarcas] = useState<{ porOlhar: ReadonlyMap<string, readonly Marca[]>; daMesa: readonly Marca[] }>({ porOlhar: new Map(), daMesa: SEM_MARCAS });

  const mostrar = useCallback((gravar: boolean) => {
    const porOlhar = new Map([...memorias.current].map(([id, m]) => [id, m.marcas])), daMesa = marcasDaMesa(memorias.current.values());
    setMarcas((a) => {
      const mesmos = a.porOlhar.size === porOlhar.size && [...porOlhar].every(([id, m]) => a.porOlhar.get(id) === m), mesa = iguais(a.daMesa, daMesa);
      return mesmos && mesa ? a : { porOlhar: mesmos ? a.porOlhar : porOlhar, daMesa: mesa ? a.daMesa : daMesa };
    });
    if (!gravar || !chaveRef.current) return;
    const cheias = [...porOlhar].filter(([, m]) => m.length);
    try {
      if (cheias.length) window.localStorage.setItem(chaveRef.current, JSON.stringify(Object.fromEntries(cheias)));
      else window.localStorage.removeItem(chaveRef.current);
    } catch { /* sem storage: vale até recarregar */ }
  }, []);

  const olhar = useCallback(() => {
    const c = cenaRef.current;
    if (!c) {
      // Visão desligada: ninguém está sendo seguido, mas o que já se viu continua.
      for (const [id, m] of memorias.current) if (m.seguidos.size) memorias.current.set(id, { ...m, seguidos: new Map() });
      return;
    }
    const m = mao.current;
    if (m?.solta != null) {
      const chegou = [...m.lugares].every(([id, p]) => { const t = c.alvos.find((a) => a.id === id); return !t || Math.hypot(t.centro.x - p.x, t.centro.y - p.y) < 1.2 * METRO; });
      if (chegou || performance.now() - m.solta > ESPERA_SOLTAR_MS) mao.current = null;
    }
    const naMao = mao.current?.lugares;
    const alvos = !naMao ? c.alvos : c.alvos.map((t) => {
      const p = naMao.get(t.id);
      return p ? { ...t, centro: p, disco: { x: t.disco.x + p.x - t.centro.x, y: t.disco.y + p.y - t.centro.y } } : t;
    });
    const agora = Date.now();
    let mudou = false, gravar = false;
    for (const o of c.observadores) {
      const antes = memorias.current.get(o.id) ?? MEMORIA_VAZIA;
      const depois = acompanhar(antes, alvos.map((t) => ({ ...t, visto: o.veToken(t) })), o.vePonto, c.portas, agora);
      if (depois === antes) continue;
      memorias.current.set(o.id, depois);
      mudou = true;
      if (depois.marcas !== antes.marcas) gravar = true;
    }
    if (mudou) mostrar(gravar);
  }, [mostrar]);

  // Antes de pintar: a marca entra no mesmo quadro em que o token some.
  useLayoutEffect(() => {
    cenaRef.current = cena;
    if (chaveRef.current !== chave) {
      chaveRef.current = chave;
      mao.current = null;
      let lido: unknown = null;
      try { lido = chave ? JSON.parse(window.localStorage.getItem(chave) ?? "null") : null; } catch { /* começa sem marcas */ }
      memorias.current = new Map(lido && typeof lido === "object" ? Object.entries(lido).map(([id, m]) => [id, { seguidos: new Map(), marcas: marcasDeJson(m) }]) : []);
      esquecidaRef.current = versaoEsquecida;
      mostrar(false);
    } else if (esquecidaRef.current !== versaoEsquecida) {
      esquecidaRef.current = versaoEsquecida;
      for (const [id, m] of memorias.current) memorias.current.set(id, { ...m, marcas: [] });
      mostrar(true);
    }
    olhar();
  }, [chave, cena, versaoEsquecida, olhar, mostrar]);

  const espera = useRef(0);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  /** Na tela de quem arrasta, o token só muda de lugar ao soltar; a mesa vê o caminho da mão. */
  const naMao = useCallback((e: { lugares: ReadonlyMap<string, P> } | "voltou" | "soltou") => {
    window.clearTimeout(espera.current);
    if (e === "soltou") {
      if (mao.current) { mao.current = { ...mao.current, solta: performance.now() }; espera.current = window.setTimeout(olhar, ESPERA_SOLTAR_MS + 50); }
      return;
    }
    mao.current = e === "voltou" ? null : { lugares: e.lugares, solta: null };
    olhar();
  }, [olhar]);

  return { ...marcas, naMao };
}
