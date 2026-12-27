"use client";

/**
 * Lê o registro da mesa e manda tocar cada ataque no mapa. Aqui ficam só as
 * etiquetas; o desenho, o corpo dos tokens e o lugar delas são do pintor.
 */

import { BrickWall, type LucideIcon, Shield, Swords, Target, Wind } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { TableLogEntry } from "@/lib/table";
import type { PontoAxial } from "../../dominio/escalaMapa";
import type { Segmento } from "../../dominio/visao";
import type { ObjetoDaCena } from "../cobertura";
import { lerTrocas } from "../troca";
import type { CenaDeAtaque, Icone } from "./motor";
import type { PintorDoCombate } from "./pintorDoCombate";
import { cenaDaTroca, criarRoteiro, type NoMapa } from "./roteiro";

const ICONES: Record<Icone, LucideIcon> = { alvo: Target, escudo: Shield, vento: Wind, espadas: Swords, parede: BrickWall };

/** As palavras da faixa sobre cada alvo. Apagadas até o pintor pôr no lugar. */
export function EtiquetasDoAtaque({ cenas }: { cenas: readonly CenaDeAtaque[] }) {
  return cenas.flatMap((c) => c.linhas.map((l, i) => {
    const Desenho = l.rotulo && ICONES[l.rotulo.icone];
    return l.rotulo && Desenho && (
      <span key={`${c.id}:${i}`} data-etiqueta={`${c.id}:${i}`} className={`cbt-etq ${l.rotulo.tom}`} aria-hidden="true"><Desenho size={13} strokeWidth={2.3} />{l.rotulo.texto}</span>
    );
  }));
}

export function AnimacoesDeCombate(p: {
  registro: readonly TableLogEntry[]; sceneId: string | null;
  pintor: RefObject<PintorDoCombate | null>;
  /** O que fica por cima do mapa e acompanha os corpos. */ palco: RefObject<HTMLElement | null>;
  corpos: ReadonlyMap<string, NoMapa>; objetos: readonly ObjetoDaCena[]; paredes: readonly Segmento[];
}) {
  const { registro, sceneId, pintor } = p;
  const [cenas, setCenas] = useState<readonly CenaDeAtaque[]>([]);
  const [roteiro] = useState(criarRoteiro);
  /** Onde cada alvo estava quando o ataque apareceu. */
  const lugares = useRef(new Map<string, PontoAxial>());
  const aqui = useRef(p);
  useEffect(() => { aqui.current = p; });

  useEffect(() => {
    const { corpos, objetos, paredes, palco } = aqui.current, trocas = sceneId ? lerTrocas(registro, sceneId) : [], antes = lugares.current;
    for (const a of trocas.flatMap((t) => t.alvos)) { const l = corpos.get(a.alvo.tokenId); if (l && !antes.has(a.workflowId)) antes.set(a.workflowId, l.centro); }
    const { tocar, tirar } = roteiro(trocas, sceneId, Date.now());
    for (const id of tirar) pintor.current?.tirar(id);
    const novas = tocar.flatMap((t) => cenaDaTroca(t, { mapa: corpos, objetos, paredes, antes: (id) => antes.get(id) ?? null }) ?? []);
    if (!novas.length || !pintor.current) return;
    setCenas((c) => [...c.filter((x) => !novas.some((n) => n.id === x.id)), ...novas]);
    for (const c of novas) pintor.current.tocar(c, { el: palco.current, paredes, aoEsvaziar: () => setCenas([]) });
  }, [registro, sceneId, pintor, roteiro]);

  // Outra cena, ou o combate acabou: nada fica no ar.
  useEffect(() => { const antes = lugares.current; return () => { antes.clear(); pintor.current?.limpar(); }; }, [sceneId, pintor]);

  return <EtiquetasDoAtaque cenas={cenas} />;
}
