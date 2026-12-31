/** Usurpação, Substituir: o que a máquina pode fazer no lugar do ataque, e o que ficou escolhido. Puro. */

import type { PontoAxial } from "../dominio/escalaMapa";
import type { Arsenal, Opcao } from "./arsenal";
import { type Deslocamento, type Participante, andarDe, opcoesDeMover } from "./modelo";

export type TipoDaAcao = "arma" | "mirar" | "andar";
/** Uma ação da ficha da máquina. `ate`: até quantos metros vai o golpe ou o passo; `null` = qualquer distância. */
export interface AcaoDaMaquina { chave: string; tipo: TipoDaAcao; nome: string; sub: string; pa: number; ate: number | null; arma?: { id: string | null; nome: string | null; /** Nome inteiro: é ele que escolhe o ícone. */ icone?: string; modo?: string } }

/** `arsenal: null` = máquina sem ficha: só anda. */
export function acoesDaMaquina(arsenal: Arsenal | null, p: Participante, pa: number): AcaoDaMaquina[] {
  const usos = (arsenal?.armas ?? []).flatMap((o): Opcao[] => [o, ...(o.outro ? [o.outro] : [])]).filter((o) => o.golpe && o.pa !== null && o.golpe.disparosMax > 0 && o.municao?.atual !== 0);
  const andar = opcoesDeMover(p, 1).find((o) => o.forma === "andar")!, longe = usos.some((o) => !o.golpe!.corpoACorpo);
  return [
    ...usos.map((o): AcaoDaMaquina => ({
      chave: `${o.chave}:${o.golpe!.modo ?? ""}`, tipo: "arma", nome: o.nome, sub: o.golpe!.corpoACorpo ? o.alcance : o.municao ? "Um disparo" : "Arremesso", pa: o.pa!, ate: Number(/(\d+) m$/.exec(o.alcance)?.[1] ?? 1),
      arma: { id: o.golpe!.armaInstanceId, nome: o.golpe!.armaInstanceId ? o.nome : null, ...(o.icone.arma ? { icone: o.icone.arma } : {}), ...(o.golpe!.modo ? { modo: o.golpe!.modo } : {}) },
    })),
    ...(longe ? [{ chave: "mirar", tipo: "mirar" as const, nome: "Mirar", sub: "Percepção", pa: 1, ate: null }] : []),
    ...(andarDe(p) > 0 ? [{ chave: "andar", tipo: "andar" as const, nome: "Andar", sub: `Até ${andarDe(p)} m`, pa: Math.max(1, andar.pa), ate: andarDe(p) }] : []),
  ].filter((a) => a.pa <= pa);
}

/** O que entrou no lugar do ataque. `efeito`: a ação de graça que a máquina ganhou para isso. */
export interface Substituida {
  id: string; efeito: string; tipo: TipoDaAcao; nome: string; alvo?: string; destino?: PontoAxial; origem?: PontoAxial; ate?: number; arma?: { id: string | null; modo?: string };
  /** O deslocamento da máquina antes disso. */ mov?: Deslocamento | null;
}
type O = Record<string, unknown>;
const obj = (v: unknown): O | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as O) : null);
const txt = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const ponto = (v: unknown): PontoAxial | null => { const p = obj(v); return p && Number.isFinite(p.q) && Number.isFinite(p.r) ? { q: p.q as number, r: p.r as number } : null; };
export function substituidaDeJson(v: unknown): Substituida | null {
  const s = obj(v), id = txt(s?.id), efeito = txt(s?.efeito), nome = txt(s?.nome), tipo = s?.tipo, arma = obj(s?.arma);
  if (!s || !id || !efeito || !nome || (tipo !== "arma" && tipo !== "mirar" && tipo !== "andar")) return null;
  return {
    id, efeito, nome, tipo, ...(txt(s.alvo) ? { alvo: txt(s.alvo)! } : {}), ...(ponto(s.destino) ? { destino: ponto(s.destino)! } : {}), ...(ponto(s.origem) ? { origem: ponto(s.origem)! } : {}), ...(Number.isFinite(s.ate) ? { ate: s.ate as number } : {}),
    ...(arma ? { arma: { id: txt(arma.id), ...(txt(arma.modo) ? { modo: txt(arma.modo)! } : {}) } } : {}), ...(s.mov !== undefined ? { mov: s.mov as Deslocamento | null } : {}),
  };
}
