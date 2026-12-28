/**
 * O sucesso crítico no corpo de quem o sofre: o quadro para no impacto, o
 * tranco é maior, e o efeito da arma acontece no próprio alvo. Portado das
 * pranchetas ATR (opção B) e ATS (opção E). `z` são os segundos da cena depois
 * do impacto, já descontada a parada. Puro; o desenho está em `tracoDosCriticos`.
 */

import type { PM } from "../area";
import type { PropriedadeDeCritico } from "../criticos";
import { lim, type LinhaMontada, type Pose, sai, sv } from "./motor";

/** Quanto o quadro para no impacto. */
export const PARADA = 0.1;
/** Quanto mais o alvo recua. */
export const FORCA = 1.6;
/** Do impacto à etiqueta e ao símbolo da condição. */
export const CONDICAO_EM = 0.62;
/** Quando o item derrubado para no chão. */
export const CAIU_EM = 0.5;
/** Até onde a agulha da Precisão segue depois do alvo, em metros. */
export const AGULHA = 2.5;

export interface CriticoNaCena {
  /** O que a cena mostra; vazio é só o sinal de todo sucesso crítico. */
  efeitos: readonly PropriedadeDeCritico[];
  /** Empurrão: onde o alvo termina. */ empurra: PM | null;
  /** Desarme: onde o item para. */ cai: PM | null;
  /** As condições que ficaram, como a etiqueta as escreve. */ condicao: { slug: string; texto: string } | null;
}
export type CriticoMontado = CriticoNaCena & { /** O instante do golpe. */ t: number; /** Onde a agulha acaba. */ agulha: PM };

/** Quando o corpo já parou e quando o último efeito some, contados do golpe. */
const ASSENTA: Partial<Record<PropriedadeDeCritico, number>> = { atordoamento: 1.9, empurrao: 0.8 };
const SOME: Partial<Record<PropriedadeDeCritico, number>> = { ofuscamento: 2.2, sangramento: 2.93, queimadura: 2.69, desarme: 0.8 };
/** O instante mostrado a quem pediu menos movimento. */
const QUIETO: Record<PropriedadeDeCritico, number> = { atordoamento: 0.42, contusao: 0.015, ofuscamento: 0.67, empurrao: 0.34, precisao: 0.035, desarme: 0.75, sangramento: 1.25, queimadura: 1, congelamento: 0.67 };
const maior = (l: readonly PropriedadeDeCritico[], de: Partial<Record<PropriedadeDeCritico, number>>) => Math.max(0, ...l.map((x) => de[x] ?? 0));
export const assentaEm = (c: CriticoNaCena): number => maior(c.efeitos, ASSENTA);
export const someEm = (c: CriticoNaCena): number => maior(c.efeitos, SOME);
export const quietoEm = (c: CriticoNaCena): number => maior(c.efeitos, QUIETO);

/** O caminho do Empurrão, de 0 a 1. */
export const caminhoDoEmpurrao = (z: number): number => (z <= 0 ? 0 : sai(z / 0.34));

/** O que o crítico faz com a pose do alvo. `raio`: o do corpo, em metros. */
export function poseDoCritico(p: Pose, l: LinhaMontada, s: number) {
  const c = l.critico;
  if (!c) return;
  const z = s - c.t, B = l.alvo.em;
  if (c.empurra) {
    // O corpo desliza e deixa três ecos no caminho.
    const d = { x: c.empurra.x - B.x, y: c.empurra.y - B.y }, x = caminhoDoEmpurrao(z);
    p.base = B; p.dx += d.x * x; p.dy += d.y * x;
    if (z > 0 && z < 0.8) for (const f of [0.18, 0.42, 0.66]) { const alfa = 0.42 * lim((x - f) * 7, 0, 1) * (1 - sv((z - 0.2) / 0.5)); if (alfa > 0) (p.fantasmas ??= []).push({ dx: d.x * f, dy: d.y * f, alfa }); }
  }
  if (z < 0) return;
  if (c.efeitos.includes("contusao")) { const e = Math.exp(-7 * z) * Math.cos(20 * z); p.amassa = { angulo: l.angulo, x: 1 - 0.24 * e, y: 1 + 0.18 * e }; }
  if (c.efeitos.includes("atordoamento") && z > 0 && z < 1.9) {
    // O alvo vira dois, que balançam e voltam a ser um.
    const e = Math.exp(-1.5 * z) * (1 - sv((z - 1.5) / 0.4)), off = l.alvo.raio * 0.8 * e * Math.cos(7.5 * z);
    for (const w of [-1, 1]) (p.fantasmas ??= []).push({ dx: p.dx + l.lateral.x * off * w, dy: p.dy + l.lateral.y * off * w, alfa: 0.42 * Math.min(1, e * 2.4) });
  }
}
