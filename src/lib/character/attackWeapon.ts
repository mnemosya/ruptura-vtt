/**
 * Resolução de arma/perícia/dano para a ação "Atacar" do Console de Ação —
 * checkpoint pós-v0.50 (conectar Atacar às armas do inventário).
 *
 * Puramente data-driven: perícia/atributo/dano vêm do modelo do item
 * (ItemContent.periciaAtaque/atributoAtaque/danoBase/tipoDano/subtipoDano,
 * lidos de estatisticas.* no catálogo) ou, no caso de ataque desarmado,
 * do bloco `modos[].desarmado` já publicado no próprio conteúdo da ação
 * "Atacar" (db_acoes_combate_normalizado). Nunca hardcoda arma por nome.
 */

import type { Character } from "./types";
import type { ItemContent } from "./inventory";
import type { CombatActionContent } from "./actionConsole";
import { itemDisplayName } from "./itemDisplayName";
import { danoDosDisparos } from "./rajada";

export interface AttackWeaponCandidate {
  /** id da instância de inventário, ou null para "Ataque desarmado". */
  instanceId: string | null;
  nome: string;
  itemSlug: string | null;
}

/** Armas empunhadas elegíveis para "Atacar", mais a opção de ataque desarmado (sempre disponível). */
export function getAttackWeaponCandidates(
  character: Pick<Character, "inventario">,
  itemsModelo: ItemContent[],
): AttackWeaponCandidate[] {
  const empunhadas = (character.inventario ?? []).filter((inst) => inst.estado === "empunhado");
  const candidatos: AttackWeaponCandidate[] = [];
  for (const inst of empunhadas) {
    const modelo = itemsModelo.find((m) => m.slug === inst.itemSlug);
    if (!modelo || modelo.categoria !== "arma") continue;
    candidatos.push({ instanceId: inst.id, nome: inst.itemNome ? itemDisplayName(inst, modelo) : modelo.nome, itemSlug: inst.itemSlug });
  }
  candidatos.push({ instanceId: null, nome: "Ataque desarmado", itemSlug: null });
  return candidatos;
}

export interface AttackResolution {
  skill: string | null;
  attribute: string | null;
  danoBase: string | null;
  tipoDano: string | null;
  subtipoDano: string | null;
  /** false quando dano/tipo não estão estruturados no payload — exibir "dano não estruturado". */
  danoEstruturado: boolean;
}

function findModoDesarmado(action: CombatActionContent): Record<string, unknown> | null {
  const modos = (action as unknown as Record<string, unknown>).modos;
  if (!Array.isArray(modos)) return null;
  const corpoACorpo = modos.find(
    (m) => typeof m === "object" && m !== null && (m as Record<string, unknown>).id === "corpo_a_corpo",
  ) as Record<string, unknown> | undefined;
  if (!corpoACorpo) return null;
  const desarmado = corpoACorpo.desarmado;
  return typeof desarmado === "object" && desarmado !== null ? (desarmado as Record<string, unknown>) : null;
}

/**
 * Resolve perícia/atributo/dano para o ataque. `weaponItem` null = desarmado.
 * Fallbacks (só quando o modelo não declara pericia_teste): corpo_a_corpo -> luta,
 * arremesso_disparo -> precisao, fogo -> balistica.
 */
export function resolveAttackDetails(
  character: Pick<Character, "atributos">,
  action: CombatActionContent,
  weaponItem: ItemContent | null,
  modeId?: string,
  /** Rajada: soma o dano base de cada disparo antes do Corpo. */
  rajada?: { disparos: number; bonusPorDisparo: number },
): AttackResolution {
  if (!weaponItem) {
    const desarmado = findModoDesarmado(action);
    if (!desarmado) {
      return { skill: "luta", attribute: "corpo", danoBase: null, tipoDano: null, subtipoDano: null, danoEstruturado: false };
    }
    const tipoDano = typeof desarmado.tipo_dano === "string" ? desarmado.tipo_dano : null;
    const subtipoDano = typeof desarmado.subtipo_dano === "string" ? desarmado.subtipo_dano : null;
    const formula = desarmado.dano_formula as Record<string, unknown> | undefined;
    const attribute = formula && formula.ref === "atributo" && typeof formula.id === "string" ? formula.id : "corpo";
    const valorAtributo =
      attribute === "corpo" ? character.atributos.corpo : attribute === "mente" ? character.atributos.mente : character.atributos.animo;
    return {
      skill: "luta",
      attribute,
      danoBase: String(valorAtributo),
      tipoDano,
      subtipoDano,
      danoEstruturado: tipoDano != null,
    };
  }

  const mode = weaponItem.modosAtaque?.find(m => m.id === modeId) ?? weaponItem.modosAtaque?.[0];
  const comCorpo = (base: string | null) => {
    const f = base && rajada ? danoDosDisparos(base, rajada.disparos, rajada.bonusPorDisparo) : base;
    return f && somaCorpoNoDano(weaponItem, modeId) ? somarCorpoNoDano(f, character.atributos.corpo ?? 0) : f;
  };
  if (mode) return {skill: mode.pericia_teste, attribute:mode.soma_atributo, danoBase:comCorpo(mode.dado_dano),tipoDano:mode.tipo_dano,subtipoDano:mode.subtipo_dano,danoEstruturado:true};

  const skill =
    weaponItem.periciaAtaque ??
    ((weaponItem.subtipo === "corpo_a_corpo" || weaponItem.subtipo === "ARMAS BRANCAS")
      ? "luta"
      : (weaponItem.subtipo === "arremesso_disparo" || weaponItem.subtipo === "ARMAS DE DISPARO")
        ? "precisao"
        : ["fogo", "energia", "ARMAS DE FOGO", "ARMAS DE ENERGIA"].includes(weaponItem.subtipo ?? "")
          ? "balistica"
          : null);
  const attribute = weaponItem.atributoAtaque ?? ((weaponItem.subtipo === "corpo_a_corpo" || weaponItem.subtipo === "ARMAS BRANCAS") ? "corpo" : null);
  return {
    skill,
    attribute,
    danoBase: comCorpo(weaponItem.danoBase),
    tipoDano: weaponItem.tipoDano,
    subtipoDano: weaponItem.subtipoDano,
    danoEstruturado: weaponItem.danoBase != null && weaponItem.tipoDano != null,
  };
}

/** Corpo entra no dano? Corpo a corpo, arcos e armas arremessadas; bestas, fogo e energia não (cap. 23). */
export function somaCorpoNoDano(
  modelo: { subtipo?: string | null; atributoAtaque?: string | null; modosAtaque?: { id: string; soma_atributo?: string }[] } | null | undefined,
  modoId?: string | null,
): boolean {
  if (!modelo) return false;
  const modo = modelo.modosAtaque?.find((m) => m.id === modoId) ?? modelo.modosAtaque?.[0];
  return (modo ? modo.soma_atributo : modelo.atributoAtaque) === "corpo" || ataqueCorpoACorpo(modelo, modoId);
}

/** Ataque corpo a corpo? (modo escolhido, ou o subtipo da arma sem modos). */
export function ataqueCorpoACorpo(
  modelo: { subtipo?: string | null; modosAtaque?: { id: string }[] } | null | undefined,
  modoId?: string | null,
): boolean {
  if (!modelo) return false;
  const modo = modelo.modosAtaque?.find((m) => m.id === modoId) ?? modelo.modosAtaque?.[0];
  if (modo) return modo.id === "corpo_a_corpo";
  return modelo.subtipo === "corpo_a_corpo" || modelo.subtipo === "ARMAS BRANCAS";
}

/** "1d6" + Corpo 3 → "1d6+3"; junta com o modificador que a fórmula já tiver. */
export function somarCorpoNoDano(formula: string, corpo: number): string {
  const limpa = formula.trim().replace(/\s+/g, "");
  const n = Math.trunc(corpo);
  if (!n) return formula;
  const fixo = /^-?\d+$/.test(limpa) ? Number(limpa) : null;
  if (fixo != null) return String(fixo + n);
  const m = /^(\d+d\d+)([+-]\d+)?$/.exec(limpa);
  if (!m) return formula;
  const mod = (m[2] ? Number(m[2]) : 0) + n;
  return mod ? `${m[1]}${mod > 0 ? "+" : ""}${mod}` : m[1];
}
