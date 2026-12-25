/**
 * O caminho até um ponto escolhido no menu do chão — o mesmo que o
 * arrasto montaria até ali, com as mesmas paredes, criaturas e custos.
 */

import type { Hex } from "@/lib/vtt/hex";
import type { PontoAxial } from "../dominio/escalaMapa";
import { type MapaTerreno, type Rota, custoDePasso, terrenoComCriaturas } from "../dominio/movimento";
import type { BarreirasHex, TrechoFechado } from "../dominio/paredes";
import { encontrarMenorCaminhoHex } from "../dominio/pathfindingHex";
import { type Pegada, projetarPegada } from "../dominio/pegada";
import { type Corpo, celulaDe, cruzaParede, limparCaminho, medirLivre, pousar, raioDaPegada } from "../dominio/semGrade";

export interface CaminhoPlanejado {
  rota: Rota;
  offset?: PontoAxial;
  trajeto?: PontoAxial[];
  /** Por onde desenhar, e quantos metros já custou ao chegar em cada ponto. */
  pontos: PontoAxial[];
  acumulado: number[];
  /** Metros que contam no deslocamento, com terreno difícil em dobro. */
  custo: number;
  /** Metros andados, sem terreno difícil. */
  metros: number;
}

export function acumuladoNaGrade(hexes: readonly Hex[], terreno: MapaTerreno, pegada: Pegada, janelas?: BarreirasHex): number[] {
  let soma = 0;
  return hexes.map((h, i) => (i === 0 ? 0 : (soma += custoDePasso(terreno, projetarPegada(hexes[i - 1], pegada), projetarPegada(h, pegada), janelas))));
}

export function planejarCaminho(p: {
  tokenId: string; celula: Hex; exato: PontoAxial; pegada: Pegada; destino: PontoAxial; usaGrade: boolean;
  /** Células e corpos de quem não é o próprio token. */
  ocupados: ReadonlySet<string>; alheios: readonly Corpo[];
  terreno: MapaTerreno; largura: number; altura: number;
  barreiras?: BarreirasHex; trechos: readonly TrechoFechado[]; janelas?: BarreirasHex;
}): CaminhoPlanejado | null {
  const alvo = celulaDe(p.destino);
  const porCelulas = () => encontrarMenorCaminhoHex({
    origem: p.celula, destino: alvo, terreno: p.terreno, ocupados: p.ocupados, largura: p.largura, altura: p.altura, pegada: p.pegada, barreiras: p.barreiras,
  });
  if (p.usaGrade) {
    const r = porCelulas();
    if (!r.encontrado || r.hexes.length < 2) return null;
    const comCriaturas = terrenoComCriaturas(p.terreno, p.ocupados);
    const acumulado = acumuladoNaGrade(r.hexes, comCriaturas, p.pegada, p.janelas);
    const custo = acumulado[acumulado.length - 1], metros = r.hexes.length - 1;
    return {
      rota: { pontos: r.hexes, distanciaTotal: metros, custoTotal: custo, valida: true,
        segmentos: [{ de: r.hexes[0], para: r.hexes[metros], celulas: r.hexes.slice(1), distancia: metros, custo, invalido: false, bloqueios: [] }] },
      pontos: r.hexes, acumulado, custo, metros,
    };
  }
  let linha: PontoAxial[] = [p.exato, p.destino];
  if (cruzaParede(p.exato, p.destino, p.trechos)) {
    const r = porCelulas();
    if (!r.encontrado) return null;
    linha = limparCaminho([p.exato, ...r.hexes.slice(1, -1), p.destino], 0.45, (a, b) => cruzaParede(a, b, p.trechos));
  }
  const pouso = pousar(linha, [{ tokenId: p.tokenId, celula: p.celula, exato: p.exato, pegada: p.pegada }], p.alheios, p.ocupados, p.trechos);
  if (!pouso) return null;
  const { rota: celulas, offset, trajeto } = pouso.pousos[0];
  const { rota } = medirLivre(trajeto, p.terreno, p.alheios, p.janelas, raioDaPegada(p.pegada));
  let soma = 0;
  return {
    rota: { ...rota, pontos: celulas }, offset, trajeto, pontos: trajeto,
    acumulado: [0, ...rota.segmentos.map((s) => (soma += s.custo))], custo: rota.custoTotal, metros: rota.distanciaTotal,
  };
}

/** Corta uma linha em `marco` metros: o que vem antes, o que vem depois, e o ponto da troca. */
export function cortarEm<P extends { x: number; y: number }>(pontos: readonly P[], acumulado: readonly number[], marco: number) {
  const antes: { x: number; y: number }[] = [], depois: { x: number; y: number }[] = [];
  pontos.forEach((b, i) => {
    if (acumulado[i] <= marco) { antes.push(b); return; }
    if (depois.length === 0) {
      const a = pontos[i - 1] ?? b, de = acumulado[i - 1] ?? 0;
      const f = Math.max(0, (marco - de) / Math.max(1e-6, acumulado[i] - de));
      const troca = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      if (f > 0) antes.push(troca);
      depois.push(troca);
    }
    depois.push(b);
  });
  return { antes, depois, troca: depois[0] ?? null };
}
