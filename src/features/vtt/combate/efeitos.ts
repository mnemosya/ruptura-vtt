/**
 * O que uma magia deixa valendo: em alguém, numa arma ou no mapa. Mora
 * dentro da trilha do combate e acaba junto com ela. Puro.
 *
 * Um efeito termina no fim da mesma janela, rápida ou lenta, em que
 * começou. A Barreira fica: só perde a sustentação arcana.
 */

import { deMetros, emMetros, type PM } from "./area";
import type { PontoAxial } from "../dominio/escalaMapa";
import { AUTONOMIA, CONDUCAO, FANTASMA, IMPULSO, NEUROCHOQUE, SECRECAO, UPPERCUT } from "./arsenalNoMapa";
import { noPoligono } from "./espalhar";
import type { Janela } from "./modelo";
import { BARREIRA, NUBLAR, magiaDoCombate } from "./magias";

export type FormaDoLugar = "circulo" | "quadrado" | "parede" | "domo" | "ponto" | "contorno";
/** Um lugar do mapa. `tam`: raio, lado ou comprimento em metros. `a` e `b`: as pontas da parede. `pol`: o desenho de uma área que para na parede ou se espalha. */
export interface Lugar { c: PontoAxial; forma: FormaDoLugar; tam: number; a?: PontoAxial; b?: PontoAxial; pol?: PontoAxial[] }
export type TipoDeDispositivo = "camera" | "terminal" | "trava" | "luz" | "runa";
/** O que a Varredura da Sonda mostrou, do jeito que estava. */
export interface Dispositivo { id: string; tipo: TipoDeDispositivo; nome: string; estado: string; c: PontoAxial; sensor: boolean }

export interface Efeito {
  id: string;
  magia: string;
  escolha: number;
  /** Nível empregado na magia e nível de quem conjurou na Vertente. */
  nivel: number;
  vertente: number;
  /** Token de quem conjurou e de quem recebeu; `null` = está no mapa. */
  de: string;
  em: string | null;
  ate: { rodada: number; janela: Janela } | null;
  /** Duração que não se conta em rodadas. */
  texto: string | null;
  lugar: Lugar | null;
  pd: number | null;
  pdMax: number | null;
  esferas: number | null;
  /** O teste das Esferas neste turno: vale para todas as que saírem nele. */
  teste: { rodada: number; dado: number; sobrecarga: boolean } | null;
  arma: { id: string; nome: string } | null;
  /** Rodada em que já foi usado: Arranque, Carga Muscular, Febre… */
  usadoEm: number | null;
  /** A Armadilha já disparou: o terreno fica. */
  feito: boolean;
  /** O nome do dispositivo ou objeto. */
  alvo: string | null;
  /** Omissão: quem deixou de ser notado. */
  quem: string | null;
  dispositivos: Dispositivo[];
  /** Enlace: onde está o marcador desta pessoa, e quem estava ali quando ela o pôs. */
  marca?: Marca | null;
  /** Surto de Impacto esperando o dano: quantos dados a mais ele rola. */
  impacto?: 1 | 2 | null;
  /** Surto de Discrição: nada toca no mapa. */ discreta?: true;
  /** Acaba quando esta pessoa abre outro turno. */ ateAbrir?: string;
  /** A condição que a magia trouxe, e que sai junto com ela. */ traz?: string;
  /** Nublar: quem está protegido. */ gente?: string[];
  /** Sofreu dano desde o último teste. */ ferido?: true;
  /** Dano a rolar pela mesa do narrador. */ deve?: { rodada: number; dado: string };
  /** Assombrar: de que lado vem a sombra nesta rodada, em graus no mapa, e o que o alvo respondeu. */ susto?: Susto;
  /** Habilidade de arma: o que este efeito encerrou, para o Desfazer devolver. */ antes?: Efeito[];
  /** A próxima ação, de até tantos PA, não gasta nenhum. */ livre?: number;
}

export type RespostaAoSusto = "fugir" | "confrontar" | "ignorar";
export interface Susto { rodada: number; rumo: number; resposta: RespostaAoSusto | null; /** Só depois de responder: o que o Desfazer precisa saber. */ volta?: VoltaDoSusto }
/** De onde a pessoa fugiu, o teste que ela abriu, se a resposta abriu o turno, quantos PA ela tinha gasto logo depois e quantos a resposta tirou de fato (sem isto, 1). */
export interface VoltaDoSusto { c?: PontoAxial; teste?: string; abriu: boolean; gasto: number; pago?: number }
/** `giro`: para onde a pessoa marcada olhava, em graus na tela. */
export interface Marca { c: PontoAxial; token: string | null; giro: number }
export function marcadorDeJson(v: unknown): Marca | null {
  const m = obj(v), c = ponto(m?.c);
  return m && c ? { c, token: txt(m.token), giro: num(m.giro) ?? 0 } : null;
}

export type MudancaDeEfeito = Partial<Pick<Efeito, "marca" | "pd" | "esferas" | "teste" | "usadoEm" | "feito" | "texto" | "ate" | "arma" | "impacto" | "gente" | "deve" | "ferido" | "susto">>;

export function efeitoNovo(e: Pick<Efeito, "id" | "magia" | "de"> & Partial<Efeito>): Efeito {
  return { escolha: 0, nivel: 1, vertente: 1, em: null, ate: null, texto: null, lugar: null, pd: null, pdMax: null, esferas: null, teste: null, arma: null, usadoEm: null, feito: false, alvo: null, quem: null, dispositivos: [], ...e };
}

/** Quanto a magia dura, a contar de agora. */
export function prazoDe(slug: string, agora: { rodada: number; janela: Janela }): Pick<Efeito, "ate" | "texto"> {
  const d = magiaDoCombate(slug)?.dura;
  if (!d) return { ate: null, texto: null };
  if ("rodadas" in d && d.ateAgir) return { ate: { rodada: agora.rodada, janela: "lentos" }, texto: null };
  return "rodadas" in d ? { ate: { rodada: agora.rodada + d.rodadas, janela: agora.janela }, texto: null } : { ate: null, texto: d.texto };
}

export function duracaoDe(e: Efeito, rodada: number): string {
  if (e.ateAbrir) return "até o próximo turno de quem atirou";
  if (!e.ate) return e.texto ?? "";
  const faltam = e.ate.rodada - rodada;
  if (faltam > 0) return `mais ${faltam} ${faltam > 1 ? "rodadas" : "rodada"}`;
  return e.ate.janela === "lentos" ? "até o fim dos turnos lentos" : "até o fim dos turnos rápidos";
}
/** O que cada lâmina Flatline faz com quem já está sintonizado com ela. */
const NA_SINTONIA: Record<string, string> = {
  Scizzors: "Uma vez por rodada, cada lâmina já sintonizada causa +1d4 de dano ao acertar este alvo.",
  Razor: "Uma vez por rodada, a Razor causa +1d4 de dano ao acertar este alvo.",
  Edgelord: "Uma vez por rodada, se a Edgelord acertar de novo, o próximo Atacar com ela contra este alvo custa 1 PA a menos, até o fim do próximo turno de quem a empunha.",
  Guillotine: "Se a Guillotine acertar de novo e a armadura mitigar o dano, a peça atingida perde 3 MIT em vez de 1, mesmo com Resistência.",
};
/** A Sintonia do lado de quem foi atingido: o selo, o que ela faz e quando acaba. */
export function sobreASintonia(e: Efeito): { nome: string; titulo: string; faz: string | null; fim: string } | null {
  if (e.magia !== "arma_sintonia" || !e.arma) return null;
  const arma = e.arma.nome, modelo = Object.keys(NA_SINTONIA).find((m) => arma.includes(m));
  return {
    nome: modelo ? `Alvo da ${modelo}` : `Alvo de ${arma.replace(/\s*\([^)]*\)$/, "")}`, titulo: "Sintonia", faz: modelo ? NA_SINTONIA[modelo] : null,
    fim: `Acaba se a ${modelo ?? "arma"} acertar outra criatura ou se quem a empunha encerrar um turno sem atacar este alvo.`,
  };
}
/** "Túnel Atencional", "Revestimento ígneo em Facão", "Esferas de Impacto 3", "Alvo da Guillotine". */
export function nomeDoEfeito(e: Efeito): string {
  if (e.livre && e.magia === "sinaptica_laplace") return "Antecipação";
  const m = magiaDoCombate(e.magia), op = m?.escolhas?.[e.escolha]?.nome;
  if (e.magia === "biotica_peconha" && e.arma) return `Toxina em ${e.arma.nome}`;
  const sintonia = sobreASintonia(e);
  if (sintonia) return sintonia.nome;
  return `${m?.nome ?? "Magia"}${e.esferas !== null ? ` ${e.esferas}` : op ? ` ${op.toLowerCase()}` : ""}${e.arma ? ` em ${e.arma.nome}` : ""}`;
}
/** Os sinais sobre o token. As duas lâminas de um par, sintonizadas com a mesma pessoa, são um sinal só, e a Sintonia diz só o nome. */
export function sinaisDosEfeitos(nele: readonly Efeito[], rodada: number): { id: string; magia: string; dica: string }[] {
  const par = (a: Efeito, b: Efeito) => a.magia === "arma_sintonia" && b.magia === a.magia && a.de === b.de && a.em === b.em && a.arma?.nome === b.arma?.nome;
  return nele.filter((e, i) => !nele.some((o, k) => k < i && par(o, e))).map((e) => ({
    id: e.id, magia: e.magia,
    dica: e.magia === "arma_sintonia" ? nomeDoEfeito(e) : [nomeDoEfeito(e), duracaoDe(e, rodada)].filter(Boolean).join(" · "),
  }));
}

export const SEM_SUSTENTO = "Sem sustentação arcana";
/** `fimDos`: a janela que acabou; `"lentos"` é o fim da rodada. */
export function vencer(efeitos: readonly Efeito[], rodada: number, fimDos: Janela): Efeito[] {
  const venceu = (e: Efeito) => !!e.ate && (e.ate.rodada < rodada || (e.ate.rodada === rodada && (fimDos === "lentos" || e.ate.janela === "rapidos")));
  return efeitos.flatMap((e) => (!venceu(e) ? [e] : e.magia === BARREIRA ? [{ ...e, ate: null, texto: SEM_SUSTENTO }] : []));
}

/** Magias de que só vale uma por pessoa, ou uma por alvo. */
export function por(efeitos: readonly Efeito[], novo: Efeito): Efeito[] {
  const m = magiaDoCombate(novo.magia);
  // O que a habilidade de arma encerra vem escrito nela.
  if (novo.antes) efeitos = efeitos.filter((e) => !novo.antes!.some((a) => a.id === e.id));
  const sai = (e: Efeito) => e.id === novo.id || (e.magia === novo.magia && (
    novo.em ? e.em === novo.em && (novo.arma === null || e.arma?.id === novo.arma.id)
      : (!!m?.unica && e.de === novo.de) || (m?.onde === "dispositivo" && !!novo.alvo && e.alvo === novo.alvo && mesmoLugar(e.lugar, novo.lugar))));
  return [...efeitos.filter((e) => !sai(e)), novo];
}
const mesmoLugar = (a: Lugar | null, b: Lugar | null) => !!a && !!b && a.c.q === b.c.q && a.c.r === b.c.r;

/** O Revestimento acompanha a munição para dentro da arma; munição nova numa arma vazia vem sem ele. */
export function revestimentoAoRecarregar(efeitos: readonly Efeito[], tokenId: string, x: { de: string | null; trocou: boolean; carregada: { id: string; nome: string } }): { mudar: Efeito | null; tirar: Efeito | null } {
  const em = (id: string | null) => efeitos.find((e) => e.em === tokenId && e.magia === "energetica_revestimento" && !!id && e.arma?.id === id) ?? null, mudar = em(x.de);
  return { mudar, tirar: mudar || x.trocou ? em(x.carregada.id) : null };
}

/** O efeito sai e o que ele tinha encerrado volta. */
export function semEfeito(efeitos: readonly Efeito[], id: string): Efeito[] {
  const x = efeitos.find((e) => e.id === id);
  return (x?.antes ?? []).reduce<Efeito[]>((l, a) => por(l, a), efeitos.filter((e) => e !== x));
}

/** Registros da mesa, que não dizem nada a quem joga. */
const SO_DA_MESA: readonly string[] = [AUTONOMIA, FANTASMA, NEUROCHOQUE, SECRECAO, UPPERCUT, CONDUCAO];
export const aVista = (e: Efeito): boolean => !SO_DA_MESA.includes(e.magia) && !(e.magia === IMPULSO && e.feito);
export const emQuem = (efeitos: readonly Efeito[], tokenId: string) => efeitos.filter((e) => e.em === tokenId);
/** A Laplace desta pessoa, e não a ação que ela deu a alguém. */
export const laplaceDe = (efeitos: readonly Efeito[], tokenId: string): Efeito | null => efeitos.find((e) => e.em === tokenId && e.magia === "sinaptica_laplace" && !e.livre) ?? null;
export const valeEm = (efeitos: readonly Efeito[], tokenId: string, magia: string) => efeitos.find((e) => e.em === tokenId && e.magia === magia) ?? null;
export const noMapa = (efeitos: readonly Efeito[]) => efeitos.filter((e) => e.lugar && !e.em);

// ── Lugares ─────────────────────────────────────────────────────────

/** O contorno de um lugar, em metros. */
export function contorno(l: Lugar): PM[] {
  const c = emMetros(l.c);
  if (l.pol) return l.pol.map(emMetros);
  if (l.forma === "quadrado") { const h = l.tam / 2; return [{ x: c.x - h, y: c.y - h }, { x: c.x + h, y: c.y - h }, { x: c.x + h, y: c.y + h }, { x: c.x - h, y: c.y + h }]; }
  if (l.forma === "parede" && l.a && l.b) {
    const a = emMetros(l.a), b = emMetros(l.b), n = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = { x: (-(b.y - a.y) / n) * 0.2, y: ((b.x - a.x) / n) * 0.2 };
    return [{ x: a.x + w.x, y: a.y + w.y }, { x: b.x + w.x, y: b.y + w.y }, { x: b.x - w.x, y: b.y - w.y }, { x: a.x - w.x, y: a.y - w.y }];
  }
  const r = l.forma === "ponto" ? Math.max(0.5, l.tam) : l.tam, lados = l.forma === "domo" ? 32 : l.tam > 4 ? 120 : 48;
  return Array.from({ length: lados }, (_, i) => ({ x: c.x + r * Math.cos((2 * Math.PI * i) / lados), y: c.y + r * Math.sin((2 * Math.PI * i) / lados) }));
}

export function dentroDoLugar(p: PontoAxial, l: Lugar): boolean {
  const q = emMetros(p), c = emMetros(l.c);
  if (l.pol) return noPoligono(q, l.pol.map(emMetros));
  if (l.forma === "quadrado") return Math.abs(q.x - c.x) <= l.tam / 2 && Math.abs(q.y - c.y) <= l.tam / 2;
  return l.forma !== "parede" && l.forma !== "ponto" && Math.hypot(q.x - c.x, q.y - c.y) <= l.tam;
}

/** Quantos metros de um deslocamento em linha reta passam por dentro do lugar. */
export function metrosDentro(de: PontoAxial, ate: PontoAxial, l: Lugar): number {
  const a = emMetros(de), b = emMetros(ate), total = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(total / 0.1));
  let dentro = 0;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (dentroDoLugar(deMetros({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }), l)) dentro++; }
  return (total * dentro) / n;
}

/** As linhas que a Barreira põe no mapa, para o movimento e a visão. */
export function linhasDaBarreira(l: Lugar): PontoAxial[] {
  if (l.forma === "parede") return l.a && l.b ? [l.a, l.b] : [];
  const pol = contorno(l).map(deMetros);
  return l.forma === "domo" ? [...pol, pol[0]] : [];
}

/** A Barreira, e o gelo ou as raízes que fecham uma passagem. */
export const ehBarreira = (e: Efeito): boolean => !!e.lugar && (e.magia === BARREIRA || (e.lugar.forma === "parede" && (e.pd ?? 0) > 0));
/** Onde a magia age agora: a aura acompanha quem conjurou. */
export function lugarAgora(e: Efeito, centro: (id: string) => PontoAxial | null): Lugar | null {
  // Quem deixou de notar os protegidos do Nublar não carrega a área.
  const m = e.em && !e.lugar && !(e.magia === NUBLAR && e.em !== e.de) ? magiaDoCombate(e.magia) : null, c = m?.segue || m?.emVolta ? centro(e.em!) : null;
  return c ? { c, forma: "circulo", tam: (m!.raio ?? 1) + 0.3 } : e.lugar;
}

// ── jsonb ⇄ ─────────────────────────────────────────────────────────

type O = Record<string, unknown>;
const obj = (v: unknown): O | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as O) : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const txt = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v.slice(0, 200) : null);
const ponto = (v: unknown): PontoAxial | null => { const p = obj(v), q = num(p?.q), r = num(p?.r); return q !== null && r !== null ? { q, r } : null; };
const FORMAS: readonly string[] = ["circulo", "quadrado", "parede", "domo", "ponto", "contorno"], TIPOS: readonly string[] = ["camera", "terminal", "trava", "luz", "runa"];

export function lugarDeJson(v: unknown): Lugar | null {
  const l = obj(v), c = ponto(l?.c), tam = num(l?.tam);
  if (!l || !c || tam === null || tam < 0 || tam > 200 || !FORMAS.includes(l.forma as string)) return null;
  const a = ponto(l.a), b = ponto(l.b);
  if (l.forma === "parede" && (!a || !b)) return null;
  const pol = Array.isArray(l.pol) && l.pol.length <= 400 ? l.pol.flatMap((x) => ponto(x) ?? []) : [];
  if (l.forma === "contorno" && pol.length < 3) return null;
  return { c, forma: l.forma as FormaDoLugar, tam, ...(a && b ? { a, b } : {}), ...(l.forma === "contorno" ? { pol } : {}) };
}
export function dispositivosDeJson(v: unknown): Dispositivo[] {
  return (Array.isArray(v) ? v : []).slice(0, 60).flatMap((x) => {
    const d = obj(x), id = txt(d?.id), c = ponto(d?.c);
    return d && id && c && TIPOS.includes(d.tipo as string) ? [{ id, c, tipo: d.tipo as TipoDeDispositivo, nome: txt(d.nome) ?? "Dispositivo", estado: txt(d.estado) ?? "", sensor: d.sensor === true }] : [];
  });
}
function doSusto(v: unknown): { susto?: Susto } {
  const s = obj(v), rodada = num(s?.rodada), rumo = num(s?.rumo);
  if (!s || rodada === null || rumo === null) return {};
  const resposta = s.resposta === "fugir" || s.resposta === "confrontar" || s.resposta === "ignorar" ? s.resposta : null, m = resposta ? obj(s.volta) : null, c = ponto(m?.c), teste = txt(m?.teste);
  return { susto: { rodada, rumo, resposta, ...(m ? { volta: { ...(c ? { c } : {}), ...(teste ? { teste } : {}), abriu: m.abriu === true, gasto: num(m.gasto) ?? 0, ...(num(m.pago) !== null ? { pago: num(m.pago)! } : {}) } } : {}) } };
}
function daDivida(v: unknown): { deve?: { rodada: number; dado: string } } {
  const d = obj(v), rodada = num(d?.rodada), dado = txt(d?.dado);
  return d && rodada !== null && dado && /^\dd\d+$/.test(dado) ? { deve: { rodada, dado } } : {};
}
export const efeitoDeJson = (v: unknown): Efeito | null => lerEfeito(v, false);
function lerEfeito(v: unknown, dentro: boolean): Efeito | null {
  const e = obj(v), id = txt(e?.id), magia = txt(e?.magia), de = txt(e?.de);
  if (!e || !id || !magia || !de || !magiaDoCombate(magia)) return null;
  const antes = dentro || !Array.isArray(e.antes) ? [] : e.antes.slice(0, 3).flatMap((x) => lerEfeito(x, true) ?? []);
  const ate = obj(e.ate), rodada = num(ate?.rodada), teste = obj(e.teste), arma = obj(e.arma), armaId = txt(arma?.id);
  return {
    id, magia, de, em: txt(e.em), escolha: num(e.escolha) ?? 0, nivel: num(e.nivel) ?? 1, vertente: num(e.vertente) ?? 1,
    ate: rodada !== null ? { rodada, janela: ate!.janela === "lentos" ? "lentos" : "rapidos" } : null, texto: txt(e.texto),
    lugar: lugarDeJson(e.lugar), pd: num(e.pd), pdMax: num(e.pdMax), esferas: num(e.esferas),
    teste: teste && num(teste.rodada) !== null && num(teste.dado) !== null ? { rodada: num(teste.rodada)!, dado: num(teste.dado)!, sobrecarga: teste.sobrecarga === true } : null,
    arma: armaId ? { id: armaId, nome: txt(arma!.nome) ?? "Arma" } : null, usadoEm: num(e.usadoEm), feito: e.feito === true, alvo: txt(e.alvo), quem: txt(e.quem), dispositivos: dispositivosDeJson(e.dispositivos),
    ...(marcadorDeJson(e.marca) ? { marca: marcadorDeJson(e.marca) } : {}), ...(e.impacto === 1 || e.impacto === 2 ? { impacto: e.impacto } : {}), ...(e.discreta === true ? { discreta: true as const } : {}), ...(txt(e.ateAbrir) ? { ateAbrir: txt(e.ateAbrir)! } : {}), ...(antes.length ? { antes } : {}),
    ...(txt(e.traz) ? { traz: txt(e.traz)! } : {}), ...(Array.isArray(e.gente) ? { gente: e.gente.flatMap((x) => txt(x) ?? []).slice(0, 40) } : {}), ...(e.ferido === true ? { ferido: true as const } : {}), ...doSusto(e.susto), ...daDivida(e.deve), ...((num(e.livre) ?? 0) > 0 ? { livre: num(e.livre)! } : {}),
  };
}
