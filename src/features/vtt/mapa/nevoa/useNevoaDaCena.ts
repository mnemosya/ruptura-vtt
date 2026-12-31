"use client";

/**
 * Fumaça e névoa da cena: a mesma conta serve para o que cada um enxerga e
 * para o que o mapa desenha. O mundo aqui tem raio 1 (1 m = √3).
 */

import { useCallback, useMemo, useState } from "react";
import {
  ALCANCE_NA_NEVOA, ALCANCE_NO_NEVOEIRO, type Atmosfera, type ClimaNoMapa, type EfeitoDeArea,
} from "../../dominio/atmosfera";
import { regiaoDaArea, type ParametrosArea, type RegiaoArea } from "../../dominio/areaEfeito";
import {
  alcanceNaNevoa, dentroDaNuvem, nuvemDaRegiao, quantoSeVe, vistaDaFonte, type Banco, type Nuvem, type Olhar, type QuantoSeVe,
} from "../../dominio/nevoa";
import type { AberturaParede, ParedeCena } from "../../dominio/paredes";
import type { Sala } from "../../dominio/salas";
import { aberturaDeixaFumaca, poligonoVisivel, segmentosQueTapam, seVe, type Caixa, type P, type Segmento } from "../../dominio/visao";
import type { NevoaNoMapa } from "./CamadaNevoa";
import { criarDesenhista, type AreaComEfeito } from "./desenhoDaNevoa";
import type { NevoaPintada } from "./pintorDaNevoa";
import type { VistaNoNevoeiro } from "../clima/vistaQueFecha";

const RAIZ3 = Math.sqrt(3);
/** Além disso, só perto do token a névoa se afasta. */
const PERTO_M = 3;
const SEM_BANCOS: Banco[] = [], SEM_NUVENS: Nuvem[] = [], SEM_PAREDES: Segmento[] = [];

export interface AreaNaMesa { id: string; params: ParametrosArea; efeito: EfeitoDeArea; visivel: boolean }
export interface FonteDaVista { id: string; de: P }

const arredondado = (v: unknown) => JSON.stringify(v, (_, x) => typeof x === "number" ? Math.round(x * 1000) / 1000 : x);

/** Guarda a forma de cada área: só a que mudou de lugar ou de parede refaz a conta. */
function criarForneiro() {
  let paredesDe: readonly Segmento[] | null = null;
  const guardadas = new Map<string, { chave: string; regiao: RegiaoArea; nuvem: Nuvem }>();
  return (areas: readonly AreaNaMesa[], paredes: readonly Segmento[]): AreaComEfeito[] => {
    if (paredesDe !== paredes) { guardadas.clear(); paredesDe = paredes; }
    const ids = new Set(areas.map((a) => a.id));
    for (const id of guardadas.keys()) if (!ids.has(id)) guardadas.delete(id);
    return areas.flatMap((a) => {
      const chave = arredondado(a.params);
      let g = guardadas.get(a.id);
      if (g?.chave !== chave) {
        const regiao = regiaoDaArea(a.params, 1);
        if (!regiao) return [];
        g = { chave, regiao, nuvem: nuvemDaRegiao(regiao, paredes) };
        guardadas.set(a.id, g);
      }
      return [{ id: a.id, regiao: g.regiao, nuvem: g.nuvem, efeito: a.efeito, escondida: !a.visivel }];
    });
  };
}

/** O que está no ar e quanto cada fonte enxerga nele. */
export function useNevoaDaCena({ areas, atmosfera, clima, cobertas, paredes, aberturas }: {
  areas: readonly AreaNaMesa[];
  atmosfera: Pick<Atmosfera, "nevoaDaCena" | "veFumaca">;
  clima: ClimaNoMapa | null;
  cobertas: readonly Sala[];
  paredes: readonly ParedeCena[];
  aberturas: readonly AberturaParede[];
}) {
  const [fornear] = useState(criarForneiro);
  const paredesDaFumaca = useMemo(() => segmentosQueTapam(paredes, aberturas, aberturaDeixaFumaca), [paredes, aberturas]);
  const noAr = useMemo(() => fornear(areas, paredesDaFumaca), [fornear, areas, paredesDaFumaca]);
  const salas = useMemo(() => cobertas.map((s) => [s.contorno, ...s.furos]), [cobertas]);
  const nevoeiro = clima?.nevoeiro ?? null, espessa = atmosfera.nevoaDaCena?.visivel ?? false;
  const { fumacas, bancos, semEspessa } = useMemo(() => {
    const ativas = noAr.filter((a) => !a.escondida), de = (tipo: EfeitoDeArea["tipo"]) => ativas.filter((a) => a.efeito.tipo === tipo).map((a) => a.nuvem);
    const doNevoeiro: Banco[] = nevoeiro === null ? [] : [{ alcanceM: ALCANCE_NO_NEVOEIRO[nevoeiro as 0 | 1 | 2], nuvem: null, cobertas: salas }];
    const espessas = de("nevoa").map((nuvem): Banco => ({ alcanceM: ALCANCE_NA_NEVOA, nuvem }));
    if (espessa) espessas.push({ alcanceM: ALCANCE_NA_NEVOA, nuvem: null, cobertas: salas });
    return { fumacas: de("fumaca"), bancos: [...doNevoeiro, ...espessas], semEspessa: doNevoeiro };
  }, [noAr, nevoeiro, espessa, salas]);
  const veFumaca = useMemo(() => new Set(atmosfera.veFumaca), [atmosfera.veFumaca]);
  /** O que atrapalha a vista desta fonte. */
  const olharDe = useCallback((f: FonteDaVista): Olhar => {
    const passa = veFumaca.has(f.id);
    return { de: f.de, fumacas: passa ? SEM_NUVENS : fumacas, bancos: passa ? semEspessa : bancos };
  }, [veFumaca, fumacas, bancos, semEspessa]);
  return { noAr, paredesDaFumaca, salas, olharDe, veFumaca, nevoeiro, espessa, temFumaca: fumacas.length > 0, temBancos: bancos.length > 0 || semEspessa.length > 0 };
}
export type NevoaDaCenaNoAr = ReturnType<typeof useNevoaDaCena>;

/** Quanto o grupo enxerga de um token, já sabendo que nenhuma parede tapa. */
export const quantoOGrupoVe = (olhares: readonly Olhar[], centro: P, raioM: number): QuantoSeVe =>
  olhares.reduce<QuantoSeVe>((m, o) => m === 2 ? 2 : Math.max(m, quantoSeVe(o, centro, raioM)) as QuantoSeVe, 0);

/**
 * Quanto a fumaça e a névoa mostram de cada token que as paredes deixam ver.
 * Quem está atrás de uma parede para todos fica de fora do resultado.
 */
export function quantoSeVeDeCada(olhares: readonly Olhar[], alvos: readonly { id: string; centro: P; disco: P; raioM: number }[], segmentos: readonly Segmento[]): Map<string, QuantoSeVe> {
  const out = new Map<string, QuantoSeVe>();
  for (const a of alvos) {
    const livres = olhares.filter((o) => seVe(o.de, a.centro, segmentos));
    if (livres.length) out.set(a.id, quantoOGrupoVe(livres, a.disco, a.raioM));
  }
  return out;
}

/** Até onde a névoa deixa ver; `undefined` quando ela não atrapalha ninguém. */
export const tetoDaNevoa = (olhares: ReadonlyMap<P, Olhar>) =>
  [...olhares.values()].some((o) => o.bancos.length) ? (f: P, dx: number, dy: number) => alcanceNaNevoa(f, dx, dy, olhares.get(f)?.bancos ?? SEM_BANCOS) : undefined;

/** O que o mapa desenha: os itens, o que se enxerga na névoa e o recorte do token visto pela metade. */
export function useNevoaNoMapa({ ar, cenaId, rascunho, emEdicao, fontes, narrador, segmentos, caixa, tam, atmosfera }: {
  ar: NevoaDaCenaNoAr;
  cenaId: string | undefined;
  /** A área que está sendo desenhada ou ajustada. */
  rascunho: AreaNaMesa | null;
  /** Some enquanto o rascunho dela está na tela. */
  emEdicao: string | null;
  /** De onde a pessoa vê; `null` sem visão, ou para o narrador vendo tudo. */
  fontes: readonly FonteDaVista[] | null;
  narrador: boolean;
  segmentos: readonly Segmento[];
  caixa: Caixa;
  tam: number;
  atmosfera: Pick<Atmosfera, "nevoaDaCena">;
}): { nevoa: NevoaNoMapa | null; vista: VistaNoNevoeiro | null; recorte: P[][] | null; rascunhoNoAr: AreaComEfeito | null } {
  const [desenhar] = useState(() => criarDesenhista(tam));
  const [fornearRascunho] = useState(criarForneiro);
  const { noAr, olharDe, veFumaca, paredesDaFumaca, salas, nevoeiro, temFumaca, temBancos } = ar;
  const olhares = useMemo(() => fontes?.map(olharDe) ?? null, [fontes, olharDe]);
  const doRascunho = useMemo(() => fornearRascunho(rascunho ? [rascunho] : [], paredesDaFumaca), [fornearRascunho, rascunho, paredesDaFumaca]);
  const daCena = atmosfera.nevoaDaCena, jogador = fontes !== null;

  const itens = useMemo(() => {
    const todos = [...noAr.filter((a) => a.id !== emEdicao && (narrador || !a.escondida)), ...doRascunho];
    const passam = fontes !== null && fontes.length > 0 && fontes.every((f) => veFumaca.has(f.id));
    const pintadas = desenhar(todos, paredesDaFumaca, (a) => {
      if (!fontes) return null;
      if (passam && a.efeito.tipo === "nevoa") return 0.34;
      return fontes.some((f) => dentroDaNuvem(f.de, a.nuvem)) ? null : 0.32;
    });
    if (daCena && (narrador || daCena.visivel)) {
      const corte = salas.flat().map((c) => c.map((p) => ({ x: p.x * tam, y: p.y * tam })));
      const cena: NevoaPintada = {
        id: "cena", chave: arredondado(corte), numero: 7, tipo: "nevoa", forma: null, corte, escondida: !daCena.visivel, resto: passam ? 0.34 : null,
      };
      return [cena, ...pintadas];
    }
    return pintadas;
  }, [noAr, emEdicao, narrador, doRascunho, fontes, veFumaca, desenhar, paredesDaFumaca, daCena, salas, tam]);

  const noMapa = useCallback((c: readonly P[]) => c.map((p) => ({ x: p.x * tam, y: p.y * tam })), [tam]);
  const vista = useMemo((): VistaNoNevoeiro | null => {
    if (!olhares || !temBancos) return null;
    const poligonos: P[][] = [], paredes: [P, P][] = [];
    for (const { de, bancos } of olhares) {
      const alcance = (dx: number, dy: number) => alcanceNaNevoa(de, dx, dy, bancos), c = poligonoVisivel(de, segmentos, caixa, bancos.length ? alcance : undefined);
      if (c.length < 3) continue;
      // Onde a vista parou numa parede, e não na névoa, a borda é seca.
      const seca = c.map((p) => { const d = Math.hypot(p.x - de.x, p.y - de.y) || 1; return d < alcance((p.x - de.x) / d, (p.y - de.y) / d) - 0.03; }), m = noMapa(c);
      poligonos.push(m);
      c.forEach((_, i) => { const j = (i + 1) % c.length; if (seca[i] && seca[j]) paredes.push([m[i], m[j]]); });
    }
    const alcance = nevoeiro === null ? PERTO_M : ALCANCE_NO_NEVOEIRO[nevoeiro as 0 | 1 | 2];
    return { poligonos, paredes, borda: Math.min(20, alcance * RAIZ3 * tam * 0.16) };
  }, [olhares, temBancos, segmentos, caixa, noMapa, nevoeiro, tam]);
  const recorte = useMemo(
    // Sem paredes: quem está atrás de uma já ficou de fora, e o token encostado nela não é cortado.
    () => olhares && (temFumaca || temBancos) ? olhares.flatMap((o) => vistaDaFonte(o, SEM_PAREDES, caixa)).map(noMapa) : null,
    [olhares, temFumaca, temBancos, caixa, noMapa],
  );
  const vaos = useMemo(() => !olhares || !fontes || !temFumaca ? []
    : fontes.filter((f, i) => olhares[i].fumacas.length).map((f) => ({ id: f.id, x: f.de.x * tam, y: f.de.y * tam, raio: 1.5 * RAIZ3 * tam })), [olhares, fontes, temFumaca, tam]);

  /** O jogador só acompanha a fumaça de onde ele vê o chão agora. */
  const limite = useMemo(() => olhares && itens.length ? olhares.map((o) => noMapa(poligonoVisivel(o.de, segmentos, caixa))).filter((c) => c.length > 2) : null, [olhares, itens.length, segmentos, caixa, noMapa]);
  const nevoa = useMemo(() => cenaId ? { cenaId, itens, vista, vaos, jogador, limite } : null, [cenaId, itens, vista, vaos, jogador, limite]);
  return { nevoa, vista, recorte, rascunhoNoAr: doRascunho[0] ?? null };
}
