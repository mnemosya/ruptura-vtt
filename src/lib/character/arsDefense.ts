import type { Character } from "./types";
import { arsDaRegiao, setArsMitAtual, type ArsRegiao } from "./escalpos";
import { resolveMixedDamage, type ComponenteDoDano } from "./defense";
import { armaduraDaRegiao, setItemMitAtual, setItemPdAtual, type EquippedDefenseProfile } from "./inventory";

/** Resolve a camada externa antes da ARS; o desgaste de cada uma segue o cap. 14. */
export function resolveLayeredDefense(params: {
  character: Character;
  damageAmount: number;
  damageType?: string;
  damageSubtype?: string;
  /** Quando o impacto mistura tipos; a soma é `damageAmount`. */
  componentes?: readonly ComponenteDoDano[];
  /** A arma tem a propriedade Perfuração: ignora 1 de MIT, ou o número dito, em cada camada. */
  perfuracao?: boolean | number;
  /** Quanto de MIT gasta a primeira camada que segurar algo, em vez de 1. */
  desgaste?: number;
  /** Os PD do escudo perdem o dobro. */
  dobraPd?: boolean;
  wasBlocked: boolean;
  defense?: EquippedDefenseProfile;
  region?: ArsRegiao;
}) {
  const { character, defense, region, wasBlocked } = params;
  const armadura = !wasBlocked && region ? armaduraDaRegiao(defense, region) : !wasBlocked ? defense?.armadura : undefined;
  const escudo = wasBlocked ? defense?.escudo : undefined;
  const externa = resolveMixedDamage({
    componentes: params.componentes ?? [{ valor: params.damageAmount, tipo: params.damageType, subtipo: params.damageSubtype }],
    perfuracao: params.perfuracao, desgaste: params.desgaste, dobraPd: params.dobraPd,
    wasBlocked,
    armor: armadura ? { atual: armadura.mitAtual, max: armadura.mitMax, tipoProtecao: armadura.tipoProtecao } : undefined,
    shield: escudo ? { atual: escudo.pdAtual, max: escudo.pdMax, tipoProtecao: escudo.tipoProtecao } : undefined,
  });
  let next = character;
  if (armadura && externa.mitAfter !== null && externa.mitAfter !== armadura.mitAtual) next = setItemMitAtual(next, armadura.instance.id, externa.mitAfter, armadura.mitMax, armadura.regiao);
  if (escudo && externa.pdAfter !== null && externa.pdAfter !== escudo.pdAtual) next = setItemPdAtual(next, escudo.instance.id, externa.pdAfter, escudo.pdMax);

  // Bloquear já escolheu PD; a ARS cobre apenas dano físico de ataques não bloqueados.
  const fisico = externa.restantes.filter((x) => x.tipo === "fisico"), danoFisico = fisico.reduce((s, x) => s + x.valor, 0), acido = fisico.some((x) => x.subtipo === "acido");
  const ars = !wasBlocked && region && danoFisico > 0 ? arsDaRegiao(next, region) : null;
  if (!ars || externa.finalDamage <= 0) return { character: next, externa, ars: null, finalDamage: externa.finalDamage, mitigatedByArs: 0, restantes: externa.restantes, summary: externa.summary };

  const mitEfetivo = Math.max(0, ars.atual - Number(params.perfuracao ?? 0));
  const absorvido = Math.min(mitEfetivo, danoFisico);
  const mitDepois = Math.max(0, ars.atual - (absorvido > 0 ? Math.max(externa.mitigatedByMit > 0 ? 1 : params.desgaste ?? 1, acido ? 2 : 1) : 0));
  if (absorvido > 0) next = setArsMitAtual(next, ars.instancia.id, mitDepois);
  return {
    character: next,
    externa,
    ars: { instanceId: ars.instancia.id, before: ars.atual, after: mitDepois, max: ars.max },
    finalDamage: externa.finalDamage - absorvido,
    mitigatedByArs: absorvido,
    restantes: externa.restantes,
    summary: `${armadura || escudo ? externa.summary : "Sem proteção externa."} ARS (${region}) absorveu ${absorvido} (MIT ${ars.atual} → ${mitDepois}); ${externa.finalDamage - absorvido} de dano passou ao defensor.`,
  };
}
