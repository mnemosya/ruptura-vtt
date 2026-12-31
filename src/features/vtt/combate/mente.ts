/**
 * O que as magias Cognitivas de nível 3 ou mais mudam nas regras da mesa:
 * Véu, Grito Psíquico, Manada, Nublar e Assombrar. Puro.
 */

import type { PontoAxial } from "../dominio/escalaMapa";
import { metrosEntre } from "./area";
import { type Efeito, type RespostaAoSusto, valeEm } from "./efeitos";
import { ASSOMBRAR, GAIOLA, MANADA, MARIONETE, MURALHA_MENTAL, NUBLAR, VEU, magiaDoCombate } from "./magias";
import { type EstadoTrilha, type Participante, aplicarComando, encerrouTurno } from "./modelo";
import type { Parcela } from "./troca";

/** Todos os efeitos de uma mesma conjuração começam com o mesmo id. */
export const conjuracaoDe = (efeitoId: string): string => efeitoId.split(":")[0];

/** O que ajuda quem resiste a esta magia. */
export function contraMagia(efeitos: readonly Efeito[], tokenId: string, magia: string, origem: string | null): Parcela[] {
  const preso = origem ? efeitos.find((e) => e.id === origem) : null;
  return [
    ...(magiaDoCombate(magia)?.vertente === "cognitiva" && valeEm(efeitos, tokenId, VEU) ? [{ nome: "Véu", valor: 2 }] : []),
    ...(preso?.magia === GAIOLA && preso.ferido ? [{ nome: "Sofreu dano", valor: 1 }] : []),
  ];
}
/** O Véu deixa Resistente: metade do dano psíquico. */
export const psiquicoEm = (efeitos: readonly Efeito[], tokenId: string, dano: number): number => (valeEm(efeitos, tokenId, VEU) ? Math.floor(dano / 2) : dano);
/** Quem divide o mesmo Véu com esta pessoa. */
export function noMesmoVeu(efeitos: readonly Efeito[], tokenId: string): string[] {
  const meu = valeEm(efeitos, tokenId, VEU);
  return meu ? efeitos.flatMap((e) => (e.magia === VEU && e.em && e.em !== tokenId && conjuracaoDe(e.id) === conjuracaoDe(meu.id) ? [e.em] : [])) : [];
}

/** Grito Psíquico: as magias cognitivas que esta pessoa sustenta e, se houver, a Muralha que pode ir no lugar. */
export function oQueEncerra(efeitos: readonly Efeito[], tokenId: string): { id: string; nome: string }[] {
  const dela = new Map<string, string>();
  for (const e of efeitos) { const m = magiaDoCombate(e.magia); if (e.de === tokenId && m?.vertente === "cognitiva") dela.set(conjuracaoDe(e.id), m.nome); }
  const muralha = dela.size ? valeEm(efeitos, tokenId, MURALHA_MENTAL) : null;
  if (muralha) dela.set(conjuracaoDe(muralha.id), "Muralha Mental");
  return [...dela].map(([id, nome]) => ({ id, nome }));
}

// ── Manada ──────────────────────────────────────────────────────────

export const MEDO = 0, ATRACAO = 1;
/** Ao lado, com folga para o encaixe do token. */
export const ADJACENTE = 1.6;
export const manadaEm = (efeitos: readonly Efeito[], tokenId: string): Efeito | null => valeEm(efeitos, tokenId, MANADA);
/** Este deslocamento vai contra o impulso: chega mais perto do que se teme, ou larga o que atrai. */
export function contraOImpulso(e: Efeito | null, de: PontoAxial, ate: PontoAxial, fonte: PontoAxial | null): boolean {
  if (!e || !fonte) return false;
  const antes = metrosEntre(de, fonte), depois = metrosEntre(ate, fonte);
  return e.escolha === MEDO ? depois < antes - 0.3 : antes <= ADJACENTE && depois > antes + 0.3;
}
/** O primeiro PA da rodada ainda é da Atração. */
export function devePuxar(e: Efeito | null, p: Participante | null, onde: PontoAxial | null, fonte: PontoAxial | null, rodada: number): boolean {
  return !!e && e.escolha === ATRACAO && !!p && !!onde && !!fonte && p.estado.puxado !== rodada && p.paGasto === 0 && !encerrouTurno(p) && p.agiuEm.length === 0 && metrosEntre(onde, fonte) > ADJACENTE;
}

// ── Nublar ──────────────────────────────────────────────────────────

/** A aura de Nublar que protege esta pessoa. */
export const nublado = (efeitos: readonly Efeito[], tokenId: string): Efeito | null => efeitos.find((e) => e.magia === NUBLAR && e.em === e.de && !!e.gente?.includes(tokenId)) ?? null;
/** Este observador ignora quem está protegido por esta aura. */
export const ignora = (efeitos: readonly Efeito[], observador: string, aura: Efeito): boolean => efeitos.some((e) => e.magia === NUBLAR && e.em === observador && e.de === aura.de && e.em !== e.de);
/** Agiu contra quem não o notava: perde a proteção antes de a ação valer. */
export function revelar(e: EstadoTrilha, quem: string, contra: readonly string[]): EstadoTrilha {
  const aura = nublado(e.efeitos, quem);
  return aura && contra.some((id) => id !== quem && ignora(e.efeitos, id, aura)) ? aplicarComando(e, { t: "mudarEfeito", efeitoId: aura.id, mudar: { gente: aura.gente!.filter((x) => x !== quem) } }) : e;
}
/** De que aura esta ação tirou a pessoa. */
export const auraPerdida = (antes: EstadoTrilha, depois: EstadoTrilha, quem: string): string | undefined => { const a = nublado(antes.efeitos, quem); return a && !nublado(depois.efeitos, quem) ? a.id : undefined; };
/** A ação que a revelou foi desfeita: volta para a mesma aura, se ela ainda existe. */
export function velar(e: EstadoTrilha, quem: string, auraId: string | undefined): EstadoTrilha {
  const aura = auraId ? e.efeitos.find((x) => x.id === auraId) : null;
  return aura && !aura.gente?.includes(quem) ? aplicarComando(e, { t: "mudarEfeito", efeitoId: aura.id, mudar: { gente: [...(aura.gente ?? []), quem] } }) : e;
}

// ── Assombrar ───────────────────────────────────────────────────────

/** A sombra se aproxima a cada rodada. */
export const sombraNaRodada = (e: Efeito, rodada: number): number => Math.max(0, Math.min(2, 3 - ((e.ate?.rodada ?? rodada) - rodada)));
/** O que o alvo pode responder agora. Sem direção escolhida, nada. */
export function respostasAoSusto(e: Efeito, rodada: number, podeFugir: boolean): RespostaAoSusto[] {
  return e.magia !== ASSOMBRAR || e.susto?.rodada !== rodada || e.susto.resposta ? [] : podeFugir ? ["fugir", "confrontar", "ignorar"] : ["confrontar", "ignorar"];
}
const PONTOS = ["do leste", "do sudeste", "do sul", "do sudoeste", "do oeste", "do noroeste", "do norte", "do nordeste"];
/** "do nordeste", para um rumo em graus no mapa (0 = leste, 90 = sul). */
export const ladoDaSombra = (rumo: number): string => PONTOS[((Math.round(rumo / 45) % 8) + 8) % 8];
/** Quem conjurou ainda escolhe o lado nesta rodada: o alvo não encerrou o turno. */
export const pedeOLado = (e: Efeito, p: Participante | null, rodada: number): boolean => e.magia === ASSOMBRAR && !!p && !encerrouTurno(p) && e.susto?.rodada !== rodada;
/** Fugir e Confrontar custam 1 PA, e valem mesmo sem ele; o que a resposta deixou anotado serve ao Desfazer. */
export function comResposta(e: EstadoTrilha, efeitoId: string, resposta: RespostaAoSusto, mais: { c?: PontoAxial; teste?: string } = {}): EstadoTrilha {
  const x = e.efeitos.find((q) => q.id === efeitoId), p = e.participantes.find((q) => q.id === x?.em);
  if (!x?.em || !x.susto || x.susto.rodada !== e.rodada || x.susto.resposta || !p) return e;
  const y = resposta === "ignorar" ? e : aplicarComando(e, { t: "acao", id: x.em, pa: 1, inteiro: true });
  const gasto = y.participantes.find((q) => q.id === x.em)!.paGasto;
  return aplicarComando(y, { t: "mudarEfeito", efeitoId, mudar: { susto: { ...x.susto, resposta, volta: { ...mais, abriu: resposta !== "ignorar" && !p.aberto, gasto, pago: gasto - p.paGasto } } } });
}
/** A sombra volta a esperar a resposta, e o PA volta junto. */
export function semResposta(e: EstadoTrilha, efeitoId: string): EstadoTrilha {
  const x = e.efeitos.find((q) => q.id === efeitoId), s = x?.susto;
  if (!x?.em || !s?.resposta) return e;
  const y = aplicarComando(e, { t: "mudarEfeito", efeitoId, mudar: { susto: { rodada: s.rodada, rumo: s.rumo, resposta: null } } });
  return s.resposta === "ignorar" || s.rodada !== e.rodada ? y : aplicarComando(y, { t: "devolverAcao", id: x.em, pa: s.volta?.pago ?? 1, fecha: !!s.volta?.abriu });
}
/** Ignorou e o turno acabou: a mesa do narrador rola 1d6. */
export const cobraDeQuemIgnorou = (e: Efeito, p: Participante | null, rodada: number): boolean => e.magia === ASSOMBRAR && e.susto?.rodada === rodada && e.susto.resposta === "ignorar" && e.usadoEm !== rodada && !!p && encerrouTurno(p);
/** Cognitiva entra no dano do mesmo alvo uma vez por rodada. */
export const somaCognitiva = (e: Efeito, rodada: number): boolean => e.teste?.rodada !== rodada;

// ── O que acaba sozinho ─────────────────────────────────────────────

/** Nublar acaba quando quem o sustenta cai; a Marionete, também a mais de 20 m ou quando o alvo cai. */
export function acabaram(e: EstadoTrilha, onde: (id: string) => PontoAxial | null): Efeito[] {
  const caiu = (id: string | null) => { const p = e.participantes.find((x) => x.id === id); return !!p && !!(p.estado.queda || p.estado.cond.inconsciente); };
  return e.efeitos.filter((x) => {
    if (x.magia === NUBLAR) return caiu(x.de);
    if (x.magia !== MARIONETE) return false;
    const a = onde(x.de), b = x.em ? onde(x.em) : null;
    return caiu(x.de) || caiu(x.em) || (!!a && !!b && metrosEntre(a, b) > magiaDoCombate(MARIONETE)!.alcance + 0.5);
  });
}
