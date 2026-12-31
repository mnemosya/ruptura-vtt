/**
 * Resolução pura de MIT (armadura) / PD (escudo) contra dano recebido
 * — checkpoint v0.58, fase 2 (PRD 13.5/13.6/8.6). Função pura: só
 * calcula números a partir do estado defensivo ATUAL (equipado na
 * Fase 1, `getEquippedDefenseProfile`) — não muta o personagem, não
 * decide qual reação foi usada, não aplica ao PV/PE (isso é a Fase 3
 * deste checkpoint).
 *
 * Regra canônica confirmada em `db_equipamentos_normalizado_v1_2.json`
 * (enums) e PRD 13.5/13.6/8.6, ANTES da implementação:
 *   - MIT (armadura) resolve num "Acerto" normal (sem Bloquear); PD
 *     (escudo/proteção) resolve especificamente quando o defensor
 *     escolhe "Bloquear" — nunca os dois na mesma resolução (não há
 *     região corporal/sobreposição modelada ainda, PRD 13.5).
 *   - `tipo_protecao` (enum: "fisica"/"energetica"/"hibrida") só
 *     absorve dano do `tipo_dano` correspondente ("fisico"/
 *     "energetico"); "hibrida" absorve os dois. Sem dado de tipo (nem
 *     do dano nem da proteção), NÃO aplica — nunca inventa uma
 *     correspondência.
 *   - A propriedade Perfuração da ARMA ignora 1 MIT neste golpe, seja
 *     qual for o tipo de dano (cap. 23); dano perfurante sem ela não.
 *   - `subtipo_dano` "acido" dobra o desgaste da MIT (em vez de descer 1 ponto, desce 2)
 *     (`Ácido corrói MIT com penalidade dobrada`) — só quando o tipo
 *     de proteção já absorveria o dano físico (não se aplica se a
 *     armadura for só "energetica").
 *   - Bloquear: PD absorve, excesso passa ao defensor (`PD atual/
 *     máximo`, `Bloquear desconta PD`, `Excesso passa ao defensor`).
 *   - MIT/PD nunca ficam negativos; dano 0 não altera nada.
 *   - Sem armadura/escudo equipado (ou sem o equipamento certo para a
 *     reação usada): dano passa integralmente — comportamento antigo
 *     preservado (`applyAttackDamage` continua igual sem MIT/PD).
 */

export interface DefenseSourceInput {
  /** MIT ou PD atual antes desta resolução. */
  atual: number;
  max: number;
  /** `estatisticas.tipo_protecao` do modelo — `null` = dado ausente, nunca inventado. */
  tipoProtecao: string | null;
}

export interface ResolveDamageWithMitPdParams {
  damageAmount: number;
  /** `tipo_dano` do ataque (ex.: "fisico"/"energetico") — ausente = MIT/PD não é aplicado (sem dado para confirmar o tipo). */
  damageType?: string;
  /** `subtipo_dano` do ataque (ex.: "acido"/"cortante"): o ácido gasta 2 de MIT. */
  damageSubtype?: string;
  /** A arma tem a propriedade Perfuração: ignora 1 de MIT, ou o número dito. */
  perfuracao?: boolean | number;
  /** Quanto de MIT o impacto gasta quando ela segura algo, em vez de 1: o Colapso Harmônico gasta 3. */
  desgaste?: number;
  /** Os PD do escudo perdem o dobro. */
  dobraPd?: boolean;
  /** true quando o defensor usou a reação Bloquear (PRD 8.6) — nesse caso resolve contra PD, nunca MIT. */
  wasBlocked: boolean;
  /** Armadura equipada (fonte de MIT) — ausente = sem armadura ativa. */
  armor?: DefenseSourceInput;
  /** Escudo/proteção equipado (fonte de PD) — ausente = sem escudo ativo. */
  shield?: DefenseSourceInput;
}

export interface ResolveDamageWithMitPdResult {
  damageAmount: number;
  wasBlocked: boolean;
  mitigatedByMit: number;
  mitigatedByPd: number;
  mitBefore: number | null;
  mitAfter: number | null;
  pdBefore: number | null;
  pdAfter: number | null;
  /** Dano que efetivamente passa para PV/PE do defensor. */
  finalDamage: number;
  /** Resumo textual pronto para log/table_log — nunca JSON cru. */
  summary: string;
}

/** `tipo_protecao` só absorve o `tipo_dano` correspondente; "hibrida" absorve físico e energético. Sem dado suficiente, não confirma (fallback seguro: não aplica). */
function protectionMatchesDamageType(tipoProtecao: string | null, damageType: string | undefined): boolean {
  if (!tipoProtecao || !damageType) return false;
  if (tipoProtecao === "hibrida") return damageType === "fisico" || damageType === "energetico";
  if (tipoProtecao === "fisica") return damageType === "fisico";
  if (tipoProtecao === "energetica") return damageType === "energetico";
  return false;
}

function emptyMitPd(armor: DefenseSourceInput | undefined, shield: DefenseSourceInput | undefined) {
  return {
    mitBefore: armor?.atual ?? null,
    mitAfter: armor?.atual ?? null,
    pdBefore: shield?.atual ?? null,
    pdAfter: shield?.atual ?? null,
  };
}

/**
 * Resolve dano recebido contra MIT (sem Bloquear) ou PD (com
 * Bloquear). Puro — devolve os números novos, quem chama decide
 * aplicar ao personagem (Fase 3).
 */
export function resolveDamageWithMitPd(params: ResolveDamageWithMitPdParams): ResolveDamageWithMitPdResult {
  const { damageAmount, damageType, damageSubtype, wasBlocked, armor, shield } = params;

  if (damageAmount <= 0) {
    return {
      damageAmount,
      wasBlocked,
      mitigatedByMit: 0,
      mitigatedByPd: 0,
      ...emptyMitPd(armor, shield),
      finalDamage: 0,
      summary: "Sem dano a resolver.",
    };
  }

  if (wasBlocked) {
    if (!shield) {
      return {
        damageAmount,
        wasBlocked,
        mitigatedByMit: 0,
        mitigatedByPd: 0,
        ...emptyMitPd(armor, shield),
        finalDamage: damageAmount,
        summary: "Bloqueio sem escudo/proteção equipado — dano passa integralmente.",
      };
    }
    // Cap. 14, Escudos e Bloquear. Ácido dobra o que os PD perdem, não o que passa.
    const matches = protectionMatchesDamageType(shield.tipoProtecao, damageType);
    const meiaProtecao = shield.tipoProtecao === "fisica" && damageType === "energetico";
    const peso = (damageSubtype === "acido" ? 2 : 1) * (params.dobraPd ? 2 : 1);
    const perdaPd = matches || meiaProtecao ? Math.min(shield.atual, damageAmount * peso) : 0;
    const excedente = damageAmount - Math.floor(perdaPd / peso);
    const finalDamage = meiaProtecao ? Math.max(Math.floor(damageAmount / 2), excedente) : excedente;
    const pdAbsorbed = damageAmount - finalDamage;
    const pdAfter = shield.atual - perdaPd;
    return {
      damageAmount,
      wasBlocked,
      mitigatedByMit: 0,
      mitigatedByPd: pdAbsorbed,
      mitBefore: armor?.atual ?? null,
      mitAfter: armor?.atual ?? null,
      pdBefore: shield.atual,
      pdAfter,
      finalDamage,
      summary: perdaPd > 0
        ? `Bloqueio: PD absorveu ${pdAbsorbed} (PD ${shield.atual} → ${pdAfter}); ${finalDamage} de dano passou ao defensor.`
        : `Bloqueio: proteção não cobre o tipo de dano — PD não absorveu; ${finalDamage} de dano passou ao defensor.`,
    };
  }

  // Sem Bloquear — resolve contra MIT da armadura.
  if (!armor) {
    return {
      damageAmount,
      wasBlocked,
      mitigatedByMit: 0,
      mitigatedByPd: 0,
      ...emptyMitPd(armor, shield),
      finalDamage: damageAmount,
      summary: "Sem armadura equipada — dano passa integralmente.",
    };
  }
  const matches = protectionMatchesDamageType(armor.tipoProtecao, damageType);
  const perfura = matches ? Number(params.perfuracao ?? 0) : 0;
  const acido = matches && damageSubtype === "acido";
  const mitEfetivo = matches ? Math.max(0, armor.atual - perfura) : 0;
  const mitAbsorbed = matches ? Math.min(mitEfetivo, damageAmount) : 0;
  // Cap. 14, Aplicando MIT: cada impacto gasta 1 de MIT (2 no ácido), nunca o
  // quanto segurou. Físico ou energético que a armadura não cobre também gasta 1.
  const incompativel = !matches && !!armor.tipoProtecao && (damageType === "fisico" || damageType === "energetico");
  const mitAfter = Math.max(0, armor.atual - (mitAbsorbed > 0 ? Math.max(params.desgaste ?? 1, acido ? 2 : 1) : incompativel ? 1 : 0));
  const finalDamage = damageAmount - mitAbsorbed;

  const detalhes = [
    perfura > 0 && `perfuração ignora ${perfura} MIT neste golpe`,
    acido && "ácido dobra a redução de MIT",
  ].filter((d): d is string => Boolean(d));

  return {
    damageAmount,
    wasBlocked,
    mitigatedByMit: mitAbsorbed,
    mitigatedByPd: 0,
    mitBefore: armor.atual,
    mitAfter,
    pdBefore: shield?.atual ?? null,
    pdAfter: shield?.atual ?? null,
    finalDamage,
    summary: matches
      ? `MIT absorveu ${mitAbsorbed} (MIT ${armor.atual} → ${mitAfter}${detalhes.length > 0 ? `, ${detalhes.join(", ")}` : ""}); ${finalDamage} de dano passou ao defensor.`
      : `Armadura não cobre o tipo de dano — MIT não absorveu; ${finalDamage} de dano passou ao defensor.`,
  };
}

/** Uma parte do dano de um mesmo impacto: 6 cortante, 4 ígneo. */
export interface ComponenteDoDano { valor: number; tipo?: string; subtipo?: string }

/**
 * Um impacto com mais de um tipo de dano (cap. 14). A MIT entra e se
 * desgasta uma vez só, reduzindo apenas as partes que a armadura cobre. No
 * bloqueio, o escudo recebe a parte física primeiro e o resto com os PD que
 * sobraram. `restantes` é o que passou, na ordem recebida.
 */
export function resolveMixedDamage(params: { componentes: readonly ComponenteDoDano[]; perfuracao?: boolean | number; desgaste?: number; dobraPd?: boolean; wasBlocked: boolean; armor?: DefenseSourceInput; shield?: DefenseSourceInput }): ResolveDamageWithMitPdResult & { restantes: ComponenteDoDano[] } {
  const { wasBlocked, armor, shield } = params, partes = params.componentes.filter((x) => x.valor > 0), total = partes.reduce((s, x) => s + x.valor, 0);
  if (partes.length < 2) {
    const [x] = partes, r = resolveDamageWithMitPd({ damageAmount: total, damageType: x?.tipo, damageSubtype: x?.subtipo, perfuracao: params.perfuracao, desgaste: params.desgaste, dobraPd: params.dobraPd, wasBlocked, armor, shield });
    return { ...r, restantes: x ? [{ ...x, valor: r.finalDamage }] : [] };
  }
  const restantes = partes.map((x) => ({ ...x }));
  const fim = () => restantes.reduce((s, x) => s + x.valor, 0);

  if (wasBlocked) {
    let atual = shield?.atual ?? 0;
    for (const x of [...restantes].sort((a, b) => Number(b.tipo === "fisico") - Number(a.tipo === "fisico"))) {
      const r = resolveDamageWithMitPd({ damageAmount: x.valor, damageType: x.tipo, damageSubtype: x.subtipo, dobraPd: params.dobraPd, wasBlocked, armor, shield: shield && { ...shield, atual } });
      x.valor = r.finalDamage;
      atual = r.pdAfter ?? atual;
    }
    const finalDamage = fim();
    return {
      damageAmount: total, wasBlocked, mitigatedByMit: 0, mitigatedByPd: total - finalDamage, ...emptyMitPd(armor, shield), pdAfter: shield ? atual : null, finalDamage, restantes,
      summary: shield ? `Bloqueio: PD absorveu ${total - finalDamage} (PD ${shield.atual} → ${atual}); ${finalDamage} de dano passou ao defensor.` : "Bloqueio sem escudo/proteção equipado — dano passa integralmente.",
    };
  }
  if (!armor) return { damageAmount: total, wasBlocked, mitigatedByMit: 0, mitigatedByPd: 0, ...emptyMitPd(armor, shield), finalDamage: total, summary: "Sem armadura equipada — dano passa integralmente.", restantes };

  const cobertas = restantes.filter((x) => protectionMatchesDamageType(armor.tipoProtecao, x.tipo));
  let mit = Math.max(0, armor.atual - Number(params.perfuracao ?? 0)), acido = false;
  for (const x of cobertas) {
    const segura = Math.min(mit, x.valor);
    if (segura > 0 && x.subtipo === "acido") acido = true;
    mit -= segura;
    x.valor -= segura;
  }
  const finalDamage = fim(), absorvido = total - finalDamage;
  const incompativel = !!armor.tipoProtecao && restantes.some((x) => !cobertas.includes(x) && (x.tipo === "fisico" || x.tipo === "energetico"));
  const mitAfter = Math.max(0, armor.atual - (absorvido > 0 ? Math.max(params.desgaste ?? 1, acido ? 2 : 1) : incompativel ? 1 : 0));
  return {
    damageAmount: total, wasBlocked, mitigatedByMit: absorvido, mitigatedByPd: 0, ...emptyMitPd(armor, shield), mitAfter, finalDamage, restantes,
    summary: cobertas.length
      ? `MIT absorveu ${absorvido} (MIT ${armor.atual} → ${mitAfter}); ${finalDamage} de dano passou ao defensor.`
      : `Armadura não cobre o tipo de dano — MIT não absorveu; ${finalDamage} de dano passou ao defensor.`,
  };
}
