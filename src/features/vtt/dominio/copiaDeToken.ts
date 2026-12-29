/** Copiar e colar tokens: o que vai na cópia e onde ela cai. */

import type { MarcaVisibilidade } from "@/lib/vtt/visibilidade";
import type { TamanhoCriatura } from "@/lib/vtt/hex";
import type { Atmosfera } from "./atmosfera";
import { comLuzDoToken, luzDoToken, type LuzDoToken } from "./luz";
import type { PontoAxial } from "./escalaMapa";
import { celulaDe } from "./semGrade";
import type { LadoToken } from "./tokenApresentacao";

interface TokenDaCena {
  id: string; characterId: string | null; nome: string; sigla: string; lado: LadoToken; vertente: string; tamanho: TamanhoCriatura; q: number; r: number; offsetQ?: number; offsetR?: number;
  orientacao: number; direcao: number; pegadaPersonalizada: { q: number; r: number }[] | null; visivel: boolean; bloqueado: boolean; retratoUrl: string | null; retratoImageId: string | null; retratoEfetivoId: string | null;
  pvAtual: number | null; pvMax: number | null; peAtual: number | null; peMax: number | null; manaAtual: number | null; manaMax: number | null; condicoes: string[]; visibilidade?: MarcaVisibilidade[] | null; pvPublico: boolean | null;
}
export interface CopiaDeToken extends Omit<TokenDaCena, "id" | "q" | "r" | "offsetQ" | "offsetR"> {
  /** Onde o original estava: várias coladas juntas guardam o arranjo. */ ponto: PontoAxial;
  luz: LuzDoToken; veFumaca: boolean;
}

export function copiaDoToken({ id, q, r, offsetQ = 0, offsetR = 0, ...t }: TokenDaCena, a: Pick<Atmosfera, "luz" | "veFumaca">): CopiaDeToken {
  return {
    characterId: t.characterId, nome: t.nome, sigla: t.sigla, lado: t.lado, vertente: t.vertente, tamanho: t.tamanho, orientacao: t.orientacao, direcao: t.direcao,
    pegadaPersonalizada: t.pegadaPersonalizada, visivel: t.visivel, bloqueado: t.bloqueado, retratoUrl: t.retratoUrl, retratoImageId: t.retratoImageId, retratoEfetivoId: t.retratoEfetivoId,
    pvAtual: t.pvAtual, pvMax: t.pvMax, peAtual: t.peAtual, peMax: t.peMax, manaAtual: t.manaAtual, manaMax: t.manaMax, condicoes: [...t.condicoes], visibilidade: t.visibilidade ?? null, pvPublico: t.pvPublico,
    ponto: { q: q + offsetQ, r: r + offsetR }, luz: luzDoToken(a.luz, id), veFumaca: a.veFumaca.includes(id),
  };
}

/** Quanto cada cópia anda para que a do meio do grupo caia no destino. */
export function passoDaColagem(copias: readonly Pick<CopiaDeToken, "ponto">[], destino: PontoAxial, usaGrade: boolean): PontoAxial {
  const n = copias.length || 1, meio = { q: copias.reduce((s, c) => s + c.ponto.q, 0) / n, r: copias.reduce((s, c) => s + c.ponto.r, 0) / n };
  const longe = (p: PontoAxial) => { const q = p.q - meio.q, r = p.r - meio.r; return q * q + q * r + r * r; };
  const central = copias.map((c) => c.ponto).reduce((a, b) => (longe(b) < longe(a) ? b : a), copias[0]?.ponto ?? destino);
  const [de, para] = usaGrade ? [celulaDe(central), celulaDe(destino)] : [central, destino];
  return { q: para.q - de.q, r: para.r - de.r };
}

/** A luz e os sentidos moram na cena, não no token. Devolve a mesma quando não há o que levar. */
export function comSentidosDaCopia(a: Atmosfera, c: Pick<CopiaDeToken, "luz" | "veFumaca">, id: string): Atmosfera {
  const luz = comLuzDoToken(a.luz, c.luz, id);
  return luz === a.luz && !c.veFumaca ? a : { ...a, luz, veFumaca: c.veFumaca ? [...a.veFumaca, id] : a.veFumaca };
}
