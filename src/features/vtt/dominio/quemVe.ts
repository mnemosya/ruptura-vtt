/**
 * Quem vê quem: se um token enxerga o outro e, quando não, o que fica no
 * caminho. Mesmas contas da vista do jogador (parede, luz, fumaça e névoa),
 * com o motivo junto. Mundo de raio 1 (1 m = √3).
 */

import { levaLuz, luzDeixaVer, type Iluminacao } from "./luz";
import { quantoSeVe, type Olhar } from "./nevoa";
import { pontasAbertura, type AberturaParede, type ParedeCena } from "./paredes";
import { aberturaDeixaVer, ondeAVistaPara, paraMundo, type P, type Segmento } from "./visao";

export type Motivo = "ve" | "oculto" | "parede" | "porta" | "objeto" | "escuro" | "fumaca" | "nevoa";
export const NOME_DO_MOTIVO: Record<Exclude<Motivo, "ve">, string> = {
  oculto: "Oculto", parede: "Parede", porta: "Porta fechada", objeto: "Objeto", escuro: "Escuro", fumaca: "Fumaça", nevoa: "Névoa",
};

export interface TokenNaVista {
  id: string;
  /** O narrador escondeu: o jogador nem recebe este token. */
  oculto: boolean;
  centro: P;
  /** Meio do corpo e raio dele, em metros. */
  disco: P;
  raioM: number;
}
export interface CenaDaVista {
  segmentos: readonly Segmento[];
  /** Os trechos que são porta fechada. */
  portas: readonly (readonly [P, P])[];
  /** `null`: a luz não decide nada nesta cena. */
  il: Iluminacao | null;
  veNoEscuro: readonly string[];
  olharDe: (f: { id: string; de: P }) => Olhar;
}

export const portasFechadas = (paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[]): [P, P][] => {
  const porId = new Map(paredes.map((w) => [w.id, w]));
  return aberturas.flatMap((ab): [P, P][] => {
    const w = porId.get(ab.paredeId), pontas = w && !aberturaDeixaVer(ab) ? pontasAbertura(w, ab) : null;
    return pontas ? [[paraMundo(pontas[0]), paraMundo(pontas[1])]] : [];
  });
};

const noTrecho = (p: P, [a, b]: readonly [P, P]): boolean => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  return t >= -1e-6 && t <= 1 + 1e-6 && Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < 0.02;
};

/** A luz que um token carrega vai com ele na mão. */
export const comLuzNaMao = (il: Iluminacao, mao: ReadonlyMap<string, P>): Iluminacao =>
  ({ ...il, luzes: il.luzes.map((l) => { const p = l.token ? mao.get(l.token) : undefined; return p ? { ...l, pontos: [p] } : l; }) });

/** O que `de` vê de `alvo`, e o ponto em que a vista para. */
export function comoVe(de: Pick<TokenNaVista, "id" | "centro">, alvo: TokenNaVista, cena: CenaDaVista): { motivo: Motivo; ponto: P } {
  if (alvo.oculto) return { motivo: "oculto", ponto: alvo.centro };
  const bate = ondeAVistaPara(de.centro, alvo.centro, cena.segmentos);
  if (bate) return { motivo: bate.segmento.bloco ? "objeto" : cena.portas.some((p) => noTrecho(bate.ponto, p)) ? "porta" : "parede", ponto: bate.ponto };
  const { il } = cena;
  if (il?.emUso && !levaLuz(il, alvo.id) && !luzDeixaVer(il, [{ de: de.centro, veNoEscuro: cena.veNoEscuro.includes(de.id) }], alvo.centro, cena.segmentos)) return { motivo: "escuro", ponto: alvo.centro };
  const olhar = cena.olharDe({ id: de.id, de: de.centro });
  if (!quantoSeVe(olhar, alvo.disco, alvo.raioM)) return { motivo: quantoSeVe({ ...olhar, bancos: [] }, alvo.disco, alvo.raioM) ? "nevoa" : "fumaca", ponto: alvo.centro };
  return { motivo: "ve", ponto: alvo.centro };
}
