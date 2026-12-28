/** Do golpe gravado na mesa à cena da família. Sem habilidade à vista, vale a cena comum da arma. */

import type { PontoAxial } from "../../../dominio/escalaMapa";
import { emMetros, type PM } from "../../area";
import {
  ARCO_VOLTAICO, BRASA, ESPECTRO, FULMINANTE, GUILLOTINE, OVERREACH, RUINA, SOMBRA, VIBORA, VELADA, VIGILIA, VORAGEM, ehDeadlock, ehFlatline, ehRevenant, ehSidewinder,
} from "../../familias";
import type { Troca } from "../../troca";
import type { Familia } from "./base";

/** O que a mesa sabe além do golpe. */
export interface DaMesa {
  /** Colheita: quantas cargas a arma ficou guardando por este golpe. */ cargas?: (workflowId: string) => number;
  /** Disparo Velado: a arma, só para quem atirou e o narrador. */ velada?: (grupoId: string) => Troca["armaUsada"];
  /** Pulso Batedor: onde há alguém, só para quem pode saber. */ pulso?: (workflowId: string) => readonly PontoAxial[];
}
const DISRUPTOR = "armas_disruptor", MACHADO = "armas_rv_20_grudge_machado_de_mao", ESTAGIOS: Readonly<Record<string, number>> = { armas_sk_7_red_falcon_arco_curto: 0, armas_sk_24_blue_hawk_arco_composto: 2, armas_sk_60_white_vulture_arco_longo: 1 };
/** De mais longe que isto, a manopla Overreach dispara. */
const BRACO_M = 1.7;

/** `metros`: até o primeiro alvo. `comum`: a cena da arma não é de uma flecha especial. */
export function familiaDaTroca(t: Troca, { metros, comum, parte, cargas, pulso }: DaMesa & { metros: number; comum: boolean; parte: PM | null }): Familia | null {
  const slug = t.armaUsada?.slug, a = t.alvos.find((x) => !x.habilidade?.desvioDe) ?? t.alvos[0], h = a?.habilidade, com = (x: string) => !!h?.escolhas.includes(x), disparos = t.alvos.reduce((n, x) => n + x.disparos, 0), perto = t.corpoACorpo;
  if (!slug || !a || t.elemento !== null || t.esferasId || !comum) return null;
  if (h?.chamada?.length) return { nome: "chamada", machado: slug === MACHADO, pontos: h.chamada.map(emMetros) };
  if (ehRevenant(slug)) return perto || com("fica") ? null : { nome: "revenant", machado: slug === MACHADO };
  if (ehFlatline(slug)) return perto && (h?.sintoniza || h?.ressoa) ? { nome: "sintonia", sintoniza: !!h.sintoniza, ressoa: !!h.ressoa, racha: slug === GUILLOTINE && !!h.ressoa } : null;
  if (slug in ESTAGIOS) return { nome: "striker", cargas: com("sobretensao_2") ? 2 : com("sobretensao_1") ? 1 : 0, maximo: ESTAGIOS[slug] };
  if (ehSidewinder(slug)) return { nome: "serpentina" };
  if (h?.acelera) return { nome: "aftershock", ...(parte ? { parte } : {}) };
  if (ehDeadlock(slug)) return disparos > 1 ? { nome: "deadlock" } : null;
  if (slug.startsWith("armas_bb_")) return com("aberto") ? { nome: "aberto", cone: { armas_bb_6_claws_escopeta_curta: 3, armas_bb_14_sprawl_espingarda: 5 }[slug] ?? 6 } : { nome: "concentrado" };
  if (com("sismico")) return { nome: "sismico", cone: 3 };
  if (perto) for (const nome of ["varredura", "uppercut", "ariete", "martelo"] as const) if (com(nome)) return { nome };
  if (com("feixe")) return { nome: "feixe" };
  if (com("neurochoque")) return { nome: "neurochoque" };
  switch (slug) {
    case OVERREACH: return perto && metros > BRACO_M ? { nome: "punho" } : null;
    case DISRUPTOR: return { nome: "disruptor" };
    case ARCO_VOLTAICO: return disparos > 1 ? { nome: "voltaica" } : null;
    case VIBORA: return perto ? { nome: "vibora" } : null;
    case ESPECTRO: return { nome: "espectro" };
    case BRASA: return com("labareda") ? { nome: "labareda", cone: 3 } : h?.acesa && perto ? { nome: "brasa" } : null;
    case VORAGEM: return perto ? { nome: "voragem", cargas: cargas?.(a.workflowId) ?? 0 } : null;
    case FULMINANTE: return perto ? { nome: "fulminante" } : null;
    case VIGILIA: return com("pulso") ? { nome: "vigilia", pulso: true, pontos: (pulso?.(a.workflowId) ?? []).map(emMetros) } : null;
    case SOMBRA: return { nome: "sombra" };
    case VELADA: return { nome: "sombra", velado: true };
    case RUINA: return perto ? { nome: "ruina" } : null;
    default: return null;
  }
}
