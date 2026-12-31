"use client";

/**
 * O que o próximo clique faz com as MARCAS. Em Marcar, a marca aparece
 * esmaecida na célula sob o mouse. Em cima de uma marca que a pessoa pode
 * apagar, vira borracha — em qualquer ferramenta, porque o clique na
 * marca apaga em todas elas.
 *
 * O estado mora aqui, e não em `MapaHex`: mover o mouse redesenha só
 * esta camada, nunca o mapa inteiro.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Eraser } from "lucide-react";
import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import { distanciaMetros } from "../dominio/paredes";
import { DesenhoMarca, HEX_MARCA, RAIO_MARCA, TAM_GLIFO } from "./DesenhoMarca";

export interface EscolhaDeMarca {
  sinal: string;
  cor: string;
  texto: string;
  privada: boolean;
}

interface MarcaNoMapa { id: string; q: number; r: number; podeApagar: boolean }

const COR_APAGAR = "#ff5f74";
const mesmaCelula = (a: Hex | null, b: Hex | null) => a !== null && b !== null && a.q === b.q && a.r === b.r;

export function PreviaMarcacao({ escolha, marcas, svgRef, celulaDoAlvo, pontoLivre, zoom, pan, tam }: {
  /** `null` fora de Marcar: só a borracha. */
  escolha: EscolhaDeMarca | null;
  marcas: readonly MarcaNoMapa[];
  svgRef: RefObject<SVGSVGElement | null>;
  celulaDoAlvo: (alvo: EventTarget) => Hex | null;
  /** Cena sem grade: a marca vai no ponto exato, não na célula. */
  pontoLivre?: (e: { clientX: number; clientY: number }) => Hex | null;
  zoom: number;
  pan: { x: number; y: number };
  tam: number;
}) {
  const [celulaAtual, setCelulaAtual] = useState<Hex | null>(null);
  /* A célula do último clique. Até o mouse sair dela, a prévia não
     oferece a ação contrária (apagar o que acabou de ser posto). */
  const [clicada, setClicada] = useState<{ celula: Hex; acao: "marcar" | "apagar" } | null>(null);
  const ultimaTela = useRef<{ x: number; y: number } | null>(null);

  /** O mesmo lugar: a mesma célula ou, sem grade, a menos de meio metro. */
  const mesmoLugar = (a: Hex | null, b: Hex | null) => pontoLivre ? a !== null && b !== null && distanciaMetros(a, b) < 0.5 : mesmaCelula(a, b);

  const ler = (alvo: EventTarget | null) => {
    const marcaId = alvo instanceof Element ? alvo.closest<SVGGElement>("[data-marca-id]")?.dataset.marcaId : undefined;
    const marca = marcaId ? marcas.find((m) => m.id === marcaId) : undefined;
    const celula = marca ? { q: marca.q, r: marca.r } : alvo && escolha && celulaDoAlvo(alvo)
      ? (pontoLivre && ultimaTela.current ? pontoLivre({ clientX: ultimaTela.current.x, clientY: ultimaTela.current.y }) : celulaDoAlvo(alvo)) : null;
    setCelulaAtual((atual) => (mesmaCelula(atual, celula) ? atual : celula));
    setClicada((c) => (c && !mesmoLugar(c.celula, celula) ? null : c));
    return { celula, marca };
  };
  const emMarcar = escolha !== null;
  const lerRef = useRef(ler);
  useLayoutEffect(() => { lerRef.current = ler; });

  const marcaEm = (c: Hex) => marcas.find((m) => mesmoLugar(m, c));
  const marcaEmRef = useRef(marcaEm);
  useLayoutEffect(() => { marcaEmRef.current = marcaEm; });

  const sair = useCallback(() => { ultimaTela.current = null; setCelulaAtual(null); setClicada(null); }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const mover = (e: PointerEvent) => {
      // No toque não existe "antes do clique"; arrastando a câmera, também não.
      if (e.pointerType === "touch" || e.buttons > 1) { sair(); return; }
      ultimaTela.current = { x: e.clientX, y: e.clientY };
      // Arrastando um token ou laçando: passar por uma marca não a apaga.
      if (!emMarcar && e.buttons !== 0) { setCelulaAtual(null); return; }
      lerRef.current(e.target);
    };
    const apertar = (e: PointerEvent) => {
      if (e.button !== 0 || e.pointerType === "touch") return;
      const { celula, marca } = lerRef.current(e.target);
      // A marca pronta apaga já no pressionar; a célula age no clique.
      if (celula && marca?.podeApagar) setClicada({ celula, acao: "apagar" });
    };
    const clicar = (e: MouseEvent) => {
      if (!ultimaTela.current) return;
      const { celula, marca } = lerRef.current(e.target);
      if (celula && !marca) setClicada((c) => c ?? { celula, acao: marcaEmRef.current(celula) ? "apagar" : "marcar" });
    };
    svg.addEventListener("pointermove", mover);
    svg.addEventListener("pointerdown", apertar);
    svg.addEventListener("click", clicar, true);
    svg.addEventListener("pointerleave", sair);
    return () => {
      svg.removeEventListener("pointermove", mover);
      svg.removeEventListener("pointerdown", apertar);
      svg.removeEventListener("click", clicar, true);
      svg.removeEventListener("pointerleave", sair);
    };
  }, [svgRef, sair, emMarcar]);

  // Zoom com o mouse parado: a célula sob ele muda sem `pointermove`.
  useEffect(() => {
    const t = ultimaTela.current;
    if (t) lerRef.current(document.elementFromPoint(t.x, t.y));
  }, [zoom, pan.x, pan.y]);

  const existente = celulaAtual ? marcaEm(celulaAtual) : undefined;
  const naClicada = mesmoLugar(clicada?.celula ?? null, celulaAtual) ? clicada : null;
  const pousada = naClicada?.acao === "marcar" && !existente;
  const estado: "marcar" | "apagar" | "pousada" | null = !celulaAtual ? null
    : pousada ? "pousada"
    : naClicada ? null
    : existente ? (existente.podeApagar ? "apagar" : null)
    : escolha ? "marcar" : null;

  if (!celulaAtual || !estado) return null;
  const centro = hexParaPixel(existente ?? naClicada?.celula ?? celulaAtual, tam);

  return (
    <g className="rv-previa-marca" data-estado={estado} pointerEvents="none" aria-hidden="true"
      transform={`translate(${centro.x} ${centro.y})`}>
      {estado === "apagar" ? (
        <g style={{ ["--mk" as string]: COR_APAGAR, color: COR_APAGAR }}>
          {pontoLivre ? <><circle r={RAIO_MARCA} className="rv-previa-marca-veu" /><circle r={RAIO_MARCA} className="rv-marca-hex" /></>
            : <><polygon points={HEX_MARCA} className="rv-previa-marca-veu" /><polygon points={HEX_MARCA} className="rv-marca-hex" /></>}
          <g transform={`translate(${-TAM_GLIFO / 2} ${-TAM_GLIFO / 2})`}>
            <Eraser width={TAM_GLIFO} height={TAM_GLIFO} strokeWidth={1.9} />
          </g>
        </g>
      ) : escolha && (
        <DesenhoMarca sinal={escolha.sinal} cor={escolha.cor} texto={escolha.texto.trim() || null} privada={escolha.privada} redonda={!!pontoLivre} />
      )}
    </g>
  );
}
