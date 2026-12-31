"use client";

/**
 * Os dados na mão e o lançamento deles, em cima da mesa. A cena (`orbita.ts`)
 * desce com a mesa ociosa e é uma só: quem monta esta peça a pega emprestada.
 */
import { useEffect, useRef } from "react";
import { aoDecidirDado } from "./escolhaDeDados";
import type { EstiloDado } from "./estilosDado";
import type { DadoNaMao, OndeEsta } from "./maoDeDados";
import type { GravadorDaArena } from "./ArenaDados";
import type { Orbita } from "./orbita";
import type { Reproducao } from "./transmissao";

interface Cena { orbita: Orbita; meiaArena: (w: number, h: number) => { meiaX: number; meiaZ: number }; estilo: () => EstiloDado }
let modulo: Omit<Cena, "orbita"> & { criar: () => Orbita } | null = null, orbita: Orbita | null = null, emVoo: Promise<void> | null = null;

/** Baixa e prepara a cena. Sem ela, os dados caem como em qualquer rolagem. */
export function prepararMao(): Promise<void> {
  emVoo ??= Promise.all([import("./orbita"), import("./estilosDado")]).then(([o, e]) => {
    modulo = { criar: o.criarOrbita, meiaArena: o.meiaArena, estilo: e.lerEstiloDado };
    orbita ??= o.criarOrbita();
  }).catch(() => { emVoo = null; });
  return emVoo;
}
/** A cena, se já dá para usar. */
export function cenaDaMao(): Cena | null {
  if (!modulo || !orbita) return null;
  if (orbita.perdida) { orbita.descartar(); orbita = modulo.criar(); }
  return { orbita, meiaArena: modulo.meiaArena, estilo: modulo.estilo };
}

export interface Lance {
  dados: readonly { sobrecarga?: boolean }[]; forca: number;
  gravar?: (meiaX: number, meiaZ: number, estilo: EstiloDado) => GravadorDaArena | null;
}

export function ArenaDaMao({ tokenId, dados, onde, ha = 0, estilo, meia, lance, reproducao, desistiu, escolha, onParou }: {
  tokenId: string; dados: readonly DadoNaMao[]; onde: OndeEsta;
  /** Há quanto tempo o botão estava apertado quando isto montou. */ ha?: number;
  estilo?: EstiloDado; /** Arena de quem segura, em outra tela. */ meia?: { meiaX: number; meiaZ: number };
  /** Soltou: joga. */ lance?: Lance; /** O lançamento veio de outra tela. */ reproducao?: Reproducao;
  /** Guardou os dados. */ desistiu?: boolean;
  escolha?: boolean; onParou: (faces: number[]) => void;
}) {
  const host = useRef<HTMLDivElement>(null), cena = useRef<Orbita | null>(null);
  const vivos = useRef({ onde, onParou, lance });
  vivos.current = { onde, onParou, lance };
  const inicio = useRef({ dados, ha, estilo, meia, tokenId });
  useEffect(() => {
    const c = cenaDaMao(), i = inicio.current;
    if (!c || !host.current) return;
    cena.current = c.orbita;
    c.orbita.pegar(host.current, i.dados, { onde: () => vivos.current.onde(i.tokenId), estilo: i.estilo ?? c.estilo(), ha: i.ha, meia: i.meia });
    const el = host.current;
    // Outra rolagem pode já ter levado a cena para a tela dela.
    return () => { cena.current = null; if (el.querySelector("canvas")) c.orbita.limpar(); };
  }, []);
  const joga = !!lance;
  useEffect(() => { const l = vivos.current.lance; if (joga && l) cena.current?.lancar({ ...l, aoParar: (f) => vivos.current.onParou(f) }); }, [joga]);
  useEffect(() => { if (reproducao) cena.current?.reproduzir(reproducao, (f) => vivos.current.onParou(f)); }, [reproducao]);
  useEffect(() => { if (desistiu) cena.current?.guardar(() => {}); }, [desistiu]);
  useEffect(() => (escolha ? aoDecidirDado((i) => { if (i !== null) cena.current?.escolher(i); }) : undefined), [escolha]);
  return <div ref={host} data-testid="arena-da-mao" data-fase={lance || reproducao ? "jogou" : desistiu ? "guardou" : "na-mao"} style={{ position: "absolute", inset: 0, overflow: "hidden" }} />;
}
