"use client";

/**
 * 02 · Gaveta — coluna de categorias, divisória e prévias.
 * Porte da folha "Comp-Gaveta" do board "Gaveta do Montar — UI A".
 */

import { useEffect, useRef } from "react";
import { BrickWall, Box, MousePointer2, PaintBucket, ScanEye } from "lucide-react";
import { Categoria, Previa, Seta, Sub } from "./PecasMontar";

export type CategoriaMontar = "selecionar" | "estrutura" | "obstaculos" | "terreno" | "conferir";

export const CATEGORIAS_MONTAR = [
  { id: "selecionar", nome: "Selecionar", icone: MousePointer2 },
  { id: "estrutura", nome: "Estrutura", icone: BrickWall },
  { id: "obstaculos", nome: "Obstáculos", icone: Box },
  { id: "terreno", nome: "Terreno", icone: PaintBucket },
  { id: "conferir", nome: "Conferir", icone: ScanEye },
] as const satisfies readonly { id: CategoriaMontar; nome: string; icone: unknown }[];

export const PECAS_MONTAR: Record<CategoriaMontar, readonly string[]> = {
  /** Sem peça: o clique no mapa pega o que já está lá. */
  selecionar: [],
  estrutura: ["Parede", "Porta", "Janela", "Grade"],
  obstaculos: ["Contêiner", "Entulho", "Mesa", "Veículo", "Barricada", "Coluna", "Livre"],
  terreno: ["Difícil", "Bloqueado", "Apagar"],
  conferir: ["Planta", "Olho"],
};

export function ColunaCategorias({ categoria, frestas = 0, semConferir = false, semSelecionar = false, onCategoria }: {
  categoria: CategoriaMontar; frestas?: number; semConferir?: boolean; semSelecionar?: boolean; onCategoria?: (c: CategoriaMontar) => void;
}) {
  return (
    <div className="rv-mt-col" role="group" aria-label="Categorias de Construir">
      {CATEGORIAS_MONTAR.filter((c) => !(semConferir && c.id === "conferir") && !(semSelecionar && c.id === "selecionar")).map((c) => (
        <Categoria key={c.id} icone={c.icone} nome={c.nome} ativa={c.id === categoria}
          aviso={c.id === "conferir" ? frestas : 0} onClick={onCategoria && (() => onCategoria(c.id))} />
      ))}
    </div>
  );
}

export function Gaveta({ categoria, armadas, frestas = 0, seta = true, semConferir = false, semSelecionar = false, onCategoria, onPeca }: {
  categoria: CategoriaMontar;
  /** Prévias acesas: a peça na mão, ou o que está ligado em Conferir. */
  armadas: readonly string[];
  frestas?: number;
  seta?: boolean;
  /** Esconde Conferir (folhas de estudo). Na mesa ele aparece em toda cena. */
  semConferir?: boolean;
  /** Esconde Selecionar (folhas do board, anteriores a ele). */
  semSelecionar?: boolean;
  onCategoria?: (c: CategoriaMontar) => void;
  onPeca?: (nome: string) => void;
}) {
  const pecas = useRef<HTMLDivElement>(null);
  const armada = armadas[0];

  // A roda do mouse anda para o lado. Ouvinte nativo: o do React é passivo.
  useEffect(() => {
    const el = pecas.current;
    if (!el) return;
    const rolar = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16 : e.deltaY;
    };
    el.addEventListener("wheel", rolar, { passive: false });
    return () => el.removeEventListener("wheel", rolar);
  }, [categoria]);

  // Armada pelo número, ou ao voltar à categoria: a prévia vem para a vista.
  useEffect(() => {
    const el = pecas.current;
    const alvo = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !alvo) return;
    const a = alvo.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    if (a.left < b.left + 4) el.scrollLeft += a.left - b.left - 4;
    else if (a.right > b.right - 4) el.scrollLeft += a.right - b.right + 4;
  }, [categoria, armada]);

  return (
    <div className="rv-mt-gaveta">
      <div className="rv-mt-gaveta-corpo">
        <div className="rv-mt-jb">
          <div className="rv-mt-ji">
            <div className="rv-mt-gaveta-linha">
              <ColunaCategorias categoria={categoria} frestas={frestas} semConferir={semConferir} semSelecionar={semSelecionar} onCategoria={onCategoria} />
              <span className="rv-mt-gaveta-div" />
              <div key={categoria} ref={pecas} className={categoria === "selecionar" ? "rv-mt-pecas is-vazia" : "rv-mt-pecas"} role="group" aria-label={CATEGORIAS_MONTAR.find((c) => c.id === categoria)?.nome}>
                {categoria === "selecionar" && <Sub>Clique no que já está no mapa</Sub>}
                {PECAS_MONTAR[categoria].map((nome, i) => (
                  <Previa key={nome} nome={nome} tecla={i + 1} armada={armadas.includes(nome)}
                    onClick={onPeca && (() => onPeca(nome))} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      {seta && <Seta />}
    </div>
  );
}
