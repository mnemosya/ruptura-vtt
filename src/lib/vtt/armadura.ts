/** A armadura vestida, Região por Região, como a mesa mostra fora da ficha. */

import { BODY_REGIONS, armaduraDaRegiao, getEquippedDefenseProfile, type BodyRegion, type Character, type ItemContent } from "../character";

export interface PecaDeArmadura {
  instanceId: string;
  /** Para achar a descrição no catálogo. */ itemSlug: string;
  nome: string;
  mit: number;
  max: number;
  /** "fisica", "energetica" ou "hibrida". */ protecao: string | null;
  /** As Regiões que este mesmo item cobre. */ cobre: BodyRegion[];
}
export interface EscudoNaMao { instanceId: string; nome: string; pd: number; max: number }
export interface ArmaduraDoToken { pecas: Partial<Record<BodyRegion, PecaDeArmadura>>; escudo: EscudoNaMao | null }

const ehRegiao = (v: unknown): v is BodyRegion => (BODY_REGIONS as readonly unknown[]).includes(v);

/** `itens`: basta o modelo do que está vestido. */
export function armaduraDe(character: Pick<Character, "inventario">, itens: ItemContent[]): ArmaduraDoToken {
  const perfil = getEquippedDefenseProfile(character, itens), pecas: ArmaduraDoToken["pecas"] = {};
  for (const regiao of BODY_REGIONS) {
    const a = armaduraDaRegiao(perfil, regiao);
    if (a) pecas[regiao] = { instanceId: a.instance.id, itemSlug: a.instance.itemSlug, nome: a.instance.itemNome, mit: a.mitAtual, max: a.mitMax, protecao: a.tipoProtecao, cobre: a.item.regioes.filter(ehRegiao) };
  }
  const e = perfil.escudo;
  return { pecas, escudo: e ? { instanceId: e.instance.id, nome: e.instance.itemNome, pd: e.pdAtual, max: e.pdMax } : null };
}

/** No registro da troca, que a mesa inteira lê: do PN, só onde há armadura. */
export type ArmaduraNoRegistro = Partial<Record<BodyRegion, true | { mit: number; protecao: string | null }>>;
export function armaduraNoRegistro(a: ArmaduraDoToken, pn: boolean): ArmaduraNoRegistro | null {
  const o: ArmaduraNoRegistro = {};
  for (const r of BODY_REGIONS) { const p = a.pecas[r]; if (p) o[r] = pn ? true : { mit: p.mit, protecao: p.protecao }; }
  return Object.keys(o).length ? o : null;
}
export function armaduraDoRegistro(v: unknown): ArmaduraNoRegistro | null {
  if (!v || typeof v !== "object") return null;
  const o: ArmaduraNoRegistro = {};
  for (const r of BODY_REGIONS) {
    const x = (v as Record<string, unknown>)[r];
    if (x === true) o[r] = true;
    else if (x && typeof x === "object" && Number.isFinite((x as { mit?: unknown }).mit)) {
      const p = (x as { protecao?: unknown }).protecao;
      o[r] = { mit: Math.max(0, Math.trunc((x as { mit: number }).mit)), protecao: typeof p === "string" ? p : null };
    }
  }
  return Object.keys(o).length ? o : null;
}

/** A proteção reduz este tipo de dano. Sem saber um dos dois, não se afirma nada. */
export function protecaoReduz(protecao: string | null, tipoDano: string | null, subtipo?: string | null): boolean | null {
  if (!protecao || !tipoDano) return null;
  if (subtipo === "acido") return true;
  if (protecao === "hibrida") return tipoDano === "fisico" || tipoDano === "energetico";
  return protecao === "fisica" ? tipoDano === "fisico" : protecao === "energetica" ? tipoDano === "energetico" : null;
}
