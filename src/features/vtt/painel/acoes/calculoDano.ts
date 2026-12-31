import "server-only";

import { reduzirPerdaPvDaClasse } from "@/lib/character/classDamage";
import {
  armaduraDaRegiao,
  getEquippedDefenseProfile,
  normalizeCharacter,
  normalizeItemContent,
  resolveLayeredDefense,
  type BodyRegion,
} from "@/lib/character";
import type { ComponenteDoDano } from "@/lib/character/defense";
import { componentesDoDano } from "../../combate/troca";
import { getItem } from "@/lib/content";

export interface DanoCalculado {
  personagem: ReturnType<typeof normalizeCharacter>;
  danoFinal: number;
  mitigado: number;
  resumoDefesa: string | null;
  armaduraNome: string | null;
  regiao: BodyRegion | null;
  bloqueou: boolean;
  protecao: { tipo: "mit" | "pd"; antes: number; depois: number; max: number } | null;
  camadas: { nome: string; antes: number; depois: number }[];
  efeitoClasse: ReturnType<typeof reduzirPerdaPvDaClasse>["efeito"];
}

const REGIOES: readonly BodyRegion[] = ["cabeca", "tronco", "bracos", "pernas"];

/**
 * O dano que chega ao PV: região escolhida pelo ATACANTE (gravada no
 * ataque) → armadura dessa região, ou PD do escudo se a defesa foi
 * Bloquear → `resolveDamageWithMitPd` (só absorve se a proteção casar
 * com o tipo de dano). Devolve o personagem com o desgaste de MIT/PD já
 * aplicado — quem chama decide se grava (aplicar) ou só mostra (prévia).
 */
export async function calcularDano(personagemInicial: ReturnType<typeof normalizeCharacter>, p: Record<string, unknown>, dano: number, escopo: { cena: number; rodada: number }, sobrou?: readonly ComponenteDoDano[]): Promise<DanoCalculado> {
  let personagem = personagemInicial;
  const regiaoBruta = typeof p.regiao === "string" ? p.regiao : null;
  const regiao = regiaoBruta && (REGIOES as readonly string[]).includes(regiaoBruta) ? (regiaoBruta as BodyRegion) : null;
  const bloqueou = p.bloqueou === true;
  let danoFinal = dano, mitigado = 0;
  let resumoDefesa: string | null = null, armaduraNome: string | null = null;
  let protecao: { tipo: "mit" | "pd"; antes: number; depois: number; max: number } | null = null;
  let restantes: readonly ComponenteDoDano[] = [];
  const camadas: { nome: string; antes: number; depois: number }[] = [];
  if (regiao || bloqueou) {
    // Só as proteções vestidas: o catálogo inteiro é pesado e, com o banco lento, travava o dano.
    const slugs = [...new Set((personagem.inventario ?? []).filter((i) => i.equipadoDefensivo).map((i) => i.itemSlug))];
    const itens = (await Promise.all(slugs.map((s) => getItem(s)))).flatMap((d) => (d ? [normalizeItemContent(d.payload as Record<string, unknown>)] : []));
    const perfil = getEquippedDefenseProfile(personagem, itens);
    const txt = (...k: string[]) => { for (const c of k) if (typeof p[c] === "string" && p[c]) return p[c] as string; return undefined; };
    const armadura = !bloqueou && regiao ? armaduraDaRegiao(perfil, regiao) : undefined;
    const escudo = bloqueou ? perfil.escudo : undefined;
    if (armadura || escudo || regiao) {
      const r = resolveLayeredDefense({
        character: personagem,
        damageAmount: dano,
        componentes: sobrou ?? componentesDoDano({ ...p, tipoDano: txt("tipoDano", "danoTipo", "damageType"), subtipoDano: txt("subtipoDano", "danoSubtipo", "damageSubtype") }, dano),
        // A habilidade da arma: Perfuração maior, mais desgaste da armadura, o dobro nos PD do escudo.
        perfuracao: p.perfuracao === true && (typeof p.ignoraMit === "number" ? p.ignoraMit : true),
        desgaste: typeof p.gastaMit === "number" ? p.gastaMit : undefined,
        dobraPd: p.dobraPd === true,
        wasBlocked: bloqueou,
        defense: perfil,
        region: regiao ?? undefined,
      });
      personagem = r.character;
      danoFinal = r.finalDamage;
      restantes = r.restantes;
      mitigado = r.externa.mitigatedByMit + r.externa.mitigatedByPd + r.mitigatedByArs;
      resumoDefesa = r.summary;
      armaduraNome = [(armadura ?? escudo)?.instance.itemNome, r.ars ? "ARS" : null].filter(Boolean).join(" → ") || null;
      if (armadura) protecao = { tipo: "mit", antes: armadura.mitAtual, depois: r.externa.mitAfter ?? armadura.mitAtual, max: armadura.mitMax };
      if (escudo) protecao = { tipo: "pd", antes: escudo.pdAtual, depois: r.externa.pdAfter ?? escudo.pdAtual, max: escudo.pdMax };
      if (!armadura && r.ars) protecao = { tipo: "mit", antes: r.ars.before, depois: r.ars.after, max: r.ars.max };
      if (armadura) camadas.push({ nome: armadura.instance.itemNome, antes: armadura.mitAtual, depois: r.externa.mitAfter ?? armadura.mitAtual });
      if (escudo) camadas.push({ nome: escudo.instance.itemNome, antes: escudo.pdAtual, depois: r.externa.pdAfter ?? escudo.pdAtual });
      if (r.ars) camadas.push({ nome: "ARS", antes: r.ars.before, depois: r.ars.after });
    }
  }
  // O que atravessa o bloqueio atinge quem bloqueou, com a armadura dele. Sem
  // Região escolhida, vale o Tronco, a referência do cap. 14.
  if (bloqueou && protecao?.tipo === "pd" && danoFinal > 0) {
    const resto = await calcularDano(personagem, { ...p, bloqueou: false, regiao: "tronco", reducaoClasse: undefined }, danoFinal, escopo, restantes);
    personagem = resto.personagem;
    danoFinal = resto.danoFinal;
    mitigado += resto.mitigado;
    camadas.push(...resto.camadas);
    resumoDefesa = [resumoDefesa, resto.resumoDefesa].filter(Boolean).join(" · ") || null;
  }
  const reducao = reduzirPerdaPvDaClasse(personagem, danoFinal, p.reducaoClasse, escopo);
  if (reducao.efeito) {
    mitigado += danoFinal - reducao.perda;
    resumoDefesa = [resumoDefesa, reducao.efeito.nome, reducao.efeito.detalhe].filter(Boolean).join(" · ");
  }
  return { personagem: reducao.personagem, danoFinal: reducao.perda, mitigado, resumoDefesa, armaduraNome, regiao,
    bloqueou, protecao, camadas, efeitoClasse: reducao.efeito };
}
