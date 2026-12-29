/**
 * A luz desta cena: cada sala, o lado de fora, a energia do lugar e os focos.
 * Regras e contas puras, sem DOM; quem pinta é `mapa/luz/pintorDaIluminacao`.
 *
 * Cena sem nada mexido está toda acesa e aparece como sempre apareceu: só o
 * que o narrador muda fica guardado, na chave `luz` da atmosfera da cena.
 *
 * Uma sala é reconhecida por um ponto dentro dela, como nas áreas cobertas:
 * mudar as paredes não perde a luz. Distâncias em metros; geometria no mundo
 * de raio 1 (`visao.ts`), onde 1 m = √3.
 */

import type { PontoAxial } from "./escalaMapa";
import { type AberturaParede, type ParedeCena, pontasAbertura } from "./paredes";
import { dentroDaSala, type Sala } from "./salas";
import { aberturaDeixaVer, ALCANCE_PORTA_M, type P, paraAxial, paraMundo, seVe, type Segmento } from "./visao";

/** Unidades do mundo em 1 m. */
export const METRO = Math.sqrt(3);
/** 0 apagada, 1 baixa, 2 acesa. */
export type NivelDeLuz = 0 | 1 | 2;
export const FORCA_DO_NIVEL = [0, 0.5, 1] as const;

export interface LuzDeSala {
  /** Um ponto dentro da sala. */
  ponto: PontoAxial;
  nivel: NivelDeLuz;
  /** O nível para onde volta ao acender. */
  antes: 1 | 2;
  /** Uma das cores prontas ou "#rrggbb". */
  cor: string;
  falhando: boolean;
  /** Só acende com alguém dentro. */
  sensor: boolean;
  /** Quem joga acende e apaga ao lado da porta. `null`: vale o costume, toda sala tem e corredor não. */
  interruptor: boolean | null;
}
export interface LuzDeFora { nivel: NivelDeLuz; cor: string }
export const FORMATOS_DE_FOCO = ["redondo", "cone", "linha"] as const;
export type FormatoDeFoco = (typeof FORMATOS_DE_FOCO)[number];
export interface Foco {
  id: string;
  formato: FormatoDeFoco;
  /** Um ponto; na linha, o traço inteiro. */
  pontos: PontoAxial[];
  /** Metros. */
  raio: number;
  /** Para onde o cone aponta, em graus: 0 é a direita, 90 é para baixo. */
  direcao: number;
  /** De ponta a ponta do cone, em graus. */
  abertura: number;
  nivel: NivelDeLuz;
  cor: string;
  falhando: boolean;
  /** Apaga junto com a energia. */
  eletrico: boolean;
  /** Preso a este token: anda e vira com ele. */
  token: string | null;
}
export interface LuzDaCena {
  energia: boolean;
  emergencia: boolean;
  salas: LuzDeSala[];
  fora: LuzDeFora;
  focos: Foco[];
  /** Tokens com a Lanterna Rúnica acesa. */
  runica: string[];
  /** Tokens com a Lanterna Tática acesa. */
  tatica: string[];
  veNoEscuro: string[];
}

export const RAIO_MAX = 20, ABERTURA_MIN = 15, ABERTURA_MAX = 180;
/** Livro 1.5, Arsenal. */
export const ALCANCE_LANTERNA = { runica: 10, tatica: 15 } as const;
/** As duas apontam para onde o token está virado: a de mão abre mais, a da arma é um feixe. */
const ABERTURA_LANTERNA = { runica: 90, tatica: 55 } as const;
/** No escuro ainda se enxerga o que está colado no token. */
export const PERTO_NO_ESCURO = 1.5;
/** Daqui para cima, dá para ver quem está ali. */
const CLARO = 0.25;
const MAX_SALAS = 200, MAX_FOCOS = 200, MAX_PONTOS = 64, MAX_IDS = 500;

export const FORA_PADRAO: LuzDeFora = { nivel: 2, cor: "branca" };
export const LUZ_PADRAO: LuzDaCena = { energia: true, emergencia: false, salas: [], fora: FORA_PADRAO, focos: [], runica: [], tatica: [], veNoEscuro: [] };
export const FOCO_NOVO: Omit<Foco, "id" | "pontos"> = {
  formato: "redondo", raio: 6, direcao: 0, abertura: 45, nivel: 2, cor: "branca", falhando: false, eletrico: true, token: null,
};
const SALA_NOVA: Omit<LuzDeSala, "ponto"> = { nivel: 2, antes: 2, cor: "branca", falhando: false, sensor: false, interruptor: null };

// ── Cores ───────────────────────────────────────────────────────────

type Rgb = readonly [number, number, number];
export interface CorDaLuz {
  nome: string;
  /** Como a cor aparece nos botões. */
  amostra: string;
  /** O que a luz soma ao mapa, e quanto. */
  luz: Rgb;
  forca: number;
  /** A cor que o chão ganha; `null` na luz branca. */
  tinta: { cor: Rgb; forca: number } | null;
}
export const CORES_DE_LUZ: Readonly<Record<string, CorDaLuz>> = {
  branca: { nome: "Branca", amostra: "#dcebf7", luz: [176, 212, 238], forca: 0.12, tinta: null },
  ambar: { nome: "Âmbar", amostra: "#ffb35a", luz: [255, 148, 62], forca: 0.27, tinta: { cor: [255, 198, 146], forca: 0.82 } },
  ciano: { nome: "Ciano", amostra: "#4fdcff", luz: [60, 206, 255], forca: 0.2, tinta: { cor: [140, 232, 255], forca: 0.55 } },
  violeta: { nome: "Violeta", amostra: "#b48cff", luz: [164, 112, 255], forca: 0.27, tinta: { cor: [196, 168, 255], forca: 0.7 } },
  vermelha: { nome: "Vermelha", amostra: "#ff5f74", luz: [255, 52, 60], forca: 0.44, tinta: { cor: [255, 112, 112], forca: 0.85 } },
};
const HEX = /^#[0-9a-f]{6}$/i;
export const corPersonalizada = (cor: string) => HEX.test(cor);
const lim = (n: number) => Math.max(0, Math.min(1, n));
const feitas = new Map<string, CorDaLuz>();

/**
 * De qualquer cor para luz: matiz e saturação pintam; o brilho da cor só dosa
 * a força, porque quem clareia é o nível da luz.
 */
export function corDaLuz(cor: string): CorDaLuz {
  if (Object.hasOwn(CORES_DE_LUZ, cor)) return CORES_DE_LUZ[cor];
  if (!HEX.test(cor)) return CORES_DE_LUZ.branca;
  const pronta = feitas.get(cor);
  if (pronta) return pronta;
  const n = parseInt(cor.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
  const v = Math.max(...c), s = v ? (v - Math.min(...c)) / v : 0;
  const cheia = c.map((x) => (v ? x / v : 1)), [r, g, b] = cheia.map((x) => x ** 2.2);
  const peso = 0.2126 * r + 0.7152 * g + 0.0722 * b, forcaDaTinta = lim((s - 0.15) * 1.35);
  const rgb = (q: number[]) => q.map((x) => Math.round(x * 255)) as unknown as Rgb;
  const feita: CorDaLuz = {
    nome: "Personalizada",
    amostra: `#${rgb(cheia.map((x) => x * Math.max(0.62, v))).map((x) => x.toString(16).padStart(2, "0")).join("")}`,
    luz: rgb(cheia),
    forca: (0.12 + s * Math.max(0.06, 0.42 - 0.5 * peso)) * (0.35 + 0.65 * v),
    tinta: forcaDaTinta > 0.02 ? { cor: rgb(cheia.map((x) => x + (1 - x) * 0.4)), forca: forcaDaTinta } : null,
  };
  if (feitas.size > 200) feitas.clear();
  feitas.set(cor, feita);
  return feita;
}

// ── Leitura do que está guardado ────────────────────────────────────

const eObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const chave = (v: unknown, padrao: boolean) => typeof v === "boolean" ? v : padrao;
const nivel = (v: unknown, padrao: NivelDeLuz): NivelDeLuz => v === 0 || v === 1 || v === 2 ? v : padrao;
const numero = (v: unknown, min: number, max: number, padrao: number) => typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : padrao;
const corLida = (v: unknown) => typeof v === "string" && (Object.hasOwn(CORES_DE_LUZ, v) || HEX.test(v)) ? v : "branca";
const ponto = (v: unknown): PontoAxial | null =>
  eObjeto(v) && Number.isFinite(v.q) && Number.isFinite(v.r) && Math.abs(v.q as number) <= 10000 && Math.abs(v.r as number) <= 10000
    ? { q: v.q as number, r: v.r as number } : null;
const lista = (v: unknown, max: number): unknown[] => Array.isArray(v) ? v.slice(0, max) : [];
const id = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const ids = (v: unknown) => [...new Set(lista(v, MAX_IDS).filter(id))];

function focoDeJson(v: unknown): Foco | null {
  if (!eObjeto(v) || !id(v.id)) return null;
  const pontos = lista(v.pontos, MAX_PONTOS).map(ponto).filter((p): p is PontoAxial => !!p), p = FOCO_NOVO;
  const pedido = (FORMATOS_DE_FOCO as readonly unknown[]).includes(v.formato) ? v.formato as FormatoDeFoco : p.formato;
  const formato = pedido === "linha" && pontos.length < 2 ? "redondo" : pedido;
  if (!pontos.length) return null;
  return {
    id: v.id, formato, pontos: formato === "linha" ? pontos : pontos.slice(0, 1),
    raio: numero(v.raio, 1, RAIO_MAX, p.raio), direcao: numero(v.direcao, -360, 360, p.direcao), abertura: numero(v.abertura, ABERTURA_MIN, ABERTURA_MAX, p.abertura),
    nivel: nivel(v.nivel, p.nivel), cor: corLida(v.cor), falhando: chave(v.falhando, false), eletrico: chave(v.eletrico, true),
    token: formato !== "linha" && id(v.token) ? v.token : null,
  };
}

/** Dado externo: o que faltar ou vier torto vira o padrão. */
export function luzDeJson(v: unknown): LuzDaCena {
  if (!eObjeto(v)) return LUZ_PADRAO;
  const fora = eObjeto(v.fora) ? v.fora : {}, focos = new Map<string, Foco>();
  for (const bruto of lista(v.focos, MAX_FOCOS)) { const f = focoDeJson(bruto); if (f && !focos.has(f.id)) focos.set(f.id, f); }
  return {
    energia: chave(v.energia, true), emergencia: chave(v.emergencia, false),
    salas: lista(v.salas, MAX_SALAS).flatMap((s) => {
      const onde = eObjeto(s) ? ponto(s.ponto) : null;
      if (!onde || !eObjeto(s)) return [];
      const n = nivel(s.nivel, 2);
      return [{ ponto: onde, nivel: n, antes: s.antes === 1 || s.antes === 2 ? s.antes : n || 2, cor: corLida(s.cor), falhando: chave(s.falhando, false), sensor: chave(s.sensor, false), interruptor: typeof s.interruptor === "boolean" ? s.interruptor : null } satisfies LuzDeSala];
    }),
    fora: { nivel: nivel(fora.nivel, FORA_PADRAO.nivel), cor: corLida(fora.cor) },
    focos: [...focos.values()], runica: ids(v.runica), tatica: ids(v.tatica), veNoEscuro: ids(v.veNoEscuro),
  };
}

/** O narrador mexeu na luz do lugar? Uma lanterna ou um foco sozinhos não clareiam as salas. */
export const lugarMexido = (l: LuzDaCena): boolean =>
  !l.energia || l.salas.length > 0 || l.fora.nivel !== FORA_PADRAO.nivel || l.fora.cor !== FORA_PADRAO.cor;
/** Há algo além de "tudo aceso", como uma lanterna na mão? Sem isso, o mapa aparece como sempre. */
export const luzEmUso = (l: LuzDaCena): boolean =>
  lugarMexido(l) || l.focos.length > 0 || l.runica.length > 0 || l.tatica.length > 0;

// ── Mudanças ────────────────────────────────────────────────────────

const mesmoPonto = (a: PontoAxial, b: PontoAxial) => a.q === b.q && a.r === b.r;

/**
 * Leva para `para` o que os jogadores mudaram entre `antes` e `depois`: as
 * lanternas e o interruptor das salas. Sala que `para` já mudou fica como está.
 */
export function levarDosJogadores(para: LuzDaCena, antes: LuzDaCena, depois: LuzDaCena): LuzDaCena {
  const lista = (c: "runica" | "tatica") => {
    const saiu = antes[c].filter((id) => !depois[c].includes(id)), entrou = depois[c].filter((id) => !antes[c].includes(id) && !para[c].includes(id));
    return saiu.length || entrou.length ? [...para[c].filter((id) => !saiu.includes(id)), ...entrou] : para[c];
  };
  const da = (l: LuzDaCena, p: PontoAxial) => l.salas.find((s) => mesmoPonto(s.ponto, p)), nivelEm = (l: LuzDaCena, p: PontoAxial) => da(l, p)?.nivel ?? SALA_NOVA.nivel;
  let salas = para.salas;
  for (const d of depois.salas) {
    const era = nivelEm(antes, d.ponto);
    if (d.nivel === era || nivelEm(para, d.ponto) !== era) continue;
    salas = da(para, d.ponto) ? salas.map((s) => mesmoPonto(s.ponto, d.ponto) ? { ...s, nivel: d.nivel, antes: d.antes } : s) : [...salas, d];
  }
  return { ...para, runica: lista("runica"), tatica: lista("tatica"), salas };
}

const arredondar = (p: PontoAxial): PontoAxial => ({ q: Math.round(p.q * 1000) / 1000, r: Math.round(p.r * 1000) / 1000 });
const igualAoPadrao = (s: LuzDeSala) => (Object.keys(SALA_NOVA) as (keyof typeof SALA_NOVA)[]).every((k) => s[k] === SALA_NOVA[k]);

/** A luz guardada desta sala, ou acesa. */
export function luzDaSala(l: LuzDaCena, sala: Sala): Omit<LuzDeSala, "ponto"> & { ponto: PontoAxial | null } {
  return l.salas.find((s) => dentroDaSala(paraMundo(s.ponto), sala)) ?? { ...SALA_NOVA, ponto: null };
}
/** Muda uma ou várias salas. `dentro` diz o ponto que passa a marcar cada uma. */
export function mudarSalas(l: LuzDaCena, alvos: readonly { sala: Sala; dentro: P }[], mudar: (s: Omit<LuzDeSala, "ponto">) => Partial<Omit<LuzDeSala, "ponto">>): LuzDaCena {
  const resto = l.salas.filter((s) => !alvos.some((a) => dentroDaSala(paraMundo(s.ponto), a.sala)));
  const novas = alvos.map(({ sala, dentro }) => {
    const atual = luzDaSala(l, sala);
    return { ...atual, ...mudar(atual), ponto: atual.ponto ?? arredondar(paraAxial(dentro)) };
  });
  return { ...l, salas: [...resto, ...novas.filter((s) => !igualAoPadrao(s))] };
}
/** Mudar o nível lembra o último aceso, para onde o interruptor volta. */
export const comNivel = (n: NivelDeLuz) => (s: Pick<LuzDeSala, "nivel" | "antes">) => ({ nivel: n, antes: n || s.nivel || s.antes });
export const ligarOuDesligar = (s: Pick<LuzDeSala, "nivel" | "antes">) => comNivel(s.nivel ? 0 : s.antes)(s);

export const idDeFoco = (): string => crypto.randomUUID().slice(0, 12);
export const porFoco = (l: LuzDaCena, foco: Foco): LuzDaCena =>
  ({ ...l, focos: l.focos.some((f) => f.id === foco.id) ? l.focos.map((f) => f.id === foco.id ? foco : f) : [...l.focos, foco] });
export const tirarFoco = (l: LuzDaCena, alvo: string): LuzDaCena => ({ ...l, focos: l.focos.filter((f) => f.id !== alvo) });
export const pontosArredondados = (pontos: readonly PontoAxial[]) => pontos.map(arredondar);

/** Troca o formato no lugar: a linha nasce com 4 m, deitada; e volta para o meio do traço. */
export function comFormato(f: Foco, formato: FormatoDeFoco): Foco {
  if (formato === f.formato) return f;
  if (formato === "linha") {
    const c = paraMundo(f.pontos[0]);
    return { ...f, formato, token: null, pontos: pontosArredondados([-2, 2].map((m) => paraAxial({ x: c.x + m * METRO, y: c.y }))) };
  }
  return { ...f, formato, pontos: f.formato === "linha" ? pontosArredondados([paraAxial(noTraco(f.pontos.map(paraMundo), 0.5))]) : f.pontos };
}

const semId = (v: readonly string[], fora: string) => v.filter((x) => x !== fora);
/** O token saiu da cena: a luz dele vai junto. */
export function semToken(l: LuzDaCena, token: string): LuzDaCena {
  if (!l.focos.some((f) => f.token === token) && ![l.runica, l.tatica, l.veNoEscuro].some((v) => v.includes(token))) return l;
  return { ...l, focos: l.focos.filter((f) => f.token !== token), runica: semId(l.runica, token), tatica: semId(l.tatica, token), veNoEscuro: semId(l.veNoEscuro, token) };
}
/** O que um token carrega de luz: vai junto quando ele é copiado, até para outra cena. */
export interface LuzDoToken { focos: Foco[]; runica: boolean; tatica: boolean; veNoEscuro: boolean }
export const luzDoToken = (l: LuzDaCena, id: string): LuzDoToken => ({
  focos: l.focos.filter((f) => f.token === id), runica: l.runica.includes(id), tatica: l.tatica.includes(id), veNoEscuro: l.veNoEscuro.includes(id),
});
export function comLuzDoToken(l: LuzDaCena, d: LuzDoToken, id: string): LuzDaCena {
  if (!d.focos.length && !d.runica && !d.tatica && !d.veNoEscuro) return l;
  const com = (v: string[], tem: boolean) => (tem ? [...v, id] : v);
  return { ...l, focos: [...l.focos, ...d.focos.map((f) => ({ ...f, id: idDeFoco(), token: id }))], runica: com(l.runica, d.runica), tatica: com(l.tatica, d.tatica), veNoEscuro: com(l.veNoEscuro, d.veNoEscuro) };
}

// ── A planta: salas e vãos ──────────────────────────────────────────

/** Fora de qualquer sala fechada. */
export const FORA = -1;
export interface SalaDaPlanta { sala: Sala; chave: string; minX: number; minY: number; maxX: number; maxY: number; /** Corredor: a luz não faz poça no meio. */ longa: boolean }
export interface VaoDaPlanta {
  id: string;
  a: P;
  b: P;
  meio: P;
  /** Sentido do lado 0 do vão. */
  normal: P;
  /** A sala de cada lado, ou `FORA`. */
  lados: [number, number];
  /** Porta aberta ou janela. */
  aberta: boolean;
}
export interface Planta { salas: SalaDaPlanta[]; vaos: VaoDaPlanta[] }

export const salaDoPonto = (planta: Planta, p: P): number =>
  planta.salas.findIndex((s) => p.x >= s.minX && p.x <= s.maxX && p.y >= s.minY && p.y <= s.maxY && dentroDaSala(p, s.sala));

export function plantaDaLuz(salas: readonly Sala[], paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[]): Planta {
  const planta: Planta = {
    salas: salas.map((sala) => {
      const xs = sala.contorno.map((p) => p.x), ys = sala.contorno.map((p) => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const l = maxX - minX, a = maxY - minY, dentro = dentroDaSala({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, sala);
      return { sala, chave: sala.contorno.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).sort()[0] + `|${(l * a).toFixed(0)}`, minX, minY, maxX, maxY, longa: !dentro || l > 3 * a || a > 3 * l };
    }),
    vaos: [],
  };
  const porId = new Map(paredes.map((w) => [w.id, w]));
  for (const ab of aberturas) {
    const w = porId.get(ab.paredeId), pontas = w && pontasAbertura(w, ab);
    if (!pontas) continue;
    const a = paraMundo(pontas[0]), b = paraMundo(pontas[1]), l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-6) continue;
    const meio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, normal = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
    const lado = (s: 1 | -1) => salaDoPonto(planta, { x: meio.x + normal.x * s * 0.25 * METRO, y: meio.y + normal.y * s * 0.25 * METRO });
    const lados: [number, number] = [lado(1), lado(-1)];
    // Vão dentro de uma mesma sala não leva luz de um lugar a outro.
    if (lados[0] !== lados[1]) planta.vaos.push({ id: ab.id, a, b, meio, normal, lados, aberta: aberturaDeixaVer(ab) });
  }
  return planta;
}

// ── A luz agora ─────────────────────────────────────────────────────

export interface TokenNaLuz { id: string; centro: P; /** Para onde olha, em graus. */ direcao: number; visivel: boolean }
/** Foco ou lanterna no lugar em que está, já com o que a energia faz com ele. */
export interface LuzNoLugar {
  id: string;
  formato: FormatoDeFoco;
  lanterna: boolean;
  pontos: P[];
  /** Metros. */
  raio: number;
  /** Radianos. */
  direcao: number;
  abertura: number;
  /** 0 a 1. */
  forca: number;
  cor: string;
  falhando: boolean;
  token: string | null;
}
export interface SalaIluminada { forca: number; cor: string; falhando: boolean; /** Acesa, mas o sensor não vê ninguém. */ espera: boolean }
export interface Iluminacao {
  emUso: boolean;
  /** As salas têm luz própria a pintar; sem isso, ficam como o mapa é. */
  salasPintadas: boolean;
  planta: Planta;
  /** Na ordem de `planta.salas`. */
  salas: SalaIluminada[];
  /** `dia`: o mapa como ele é, sem nada por cima. */
  fora: SalaIluminada & { dia: boolean };
  luzes: LuzNoLugar[];
}
const RAD = Math.PI / 180;

export function iluminar(l: LuzDaCena, planta: Planta, tokens: readonly TokenNaLuz[]): Iluminacao {
  const porId = new Map(tokens.map((t) => [t.id, t]));
  // O narrador escondeu o token: o sensor não o entrega.
  const ocupadas = new Set(tokens.filter((t) => t.visivel).map((t) => salaDoPonto(planta, t.centro)));
  const luzes: LuzNoLugar[] = [];
  for (const f of l.focos) {
    const t = f.token ? porId.get(f.token) : null;
    if (f.token && !t) continue;
    luzes.push({
      id: f.id, formato: f.formato, lanterna: false, pontos: t ? [t.centro] : f.pontos.map(paraMundo), raio: f.raio,
      direcao: (t ? t.direcao : f.direcao) * RAD, abertura: f.abertura * RAD, cor: f.cor, falhando: f.falhando, token: f.token,
      forca: f.eletrico && !t && !l.energia ? 0 : FORCA_DO_NIVEL[f.nivel],
    });
  }
  for (const tipo of ["runica", "tatica"] as const) for (const token of l[tipo]) {
    const t = porId.get(token);
    if (t) luzes.push({
      id: `${tipo}:${token}`, formato: "cone", lanterna: true, pontos: [t.centro], raio: ALCANCE_LANTERNA[tipo],
      direcao: t.direcao * RAD, abertura: ABERTURA_LANTERNA[tipo] * RAD, cor: "ambar", falhando: false, token, forca: 1,
    });
  }
  return {
    emUso: luzEmUso(l), salasPintadas: lugarMexido(l), planta, luzes,
    salas: planta.salas.map(({ sala }, i) => {
      const s = luzDaSala(l, sala);
      if (!l.energia) return { forca: l.emergencia ? 0.5 : 0, cor: "vermelha", falhando: false, espera: false };
      const espera = s.sensor && s.nivel > 0 && !ocupadas.has(i);
      return { forca: espera ? 0 : FORCA_DO_NIVEL[s.nivel], cor: s.cor, falhando: s.falhando, espera };
    }),
    fora: { forca: FORCA_DO_NIVEL[l.fora.nivel], cor: l.fora.cor, falhando: false, espera: false, dia: l.fora.nivel === FORA_PADRAO.nivel && l.fora.cor === FORA_PADRAO.cor },
  };
}

// ── O interruptor na porta ──────────────────────────────────────────

export const temInterruptor = (s: Pick<LuzDeSala, "interruptor">, longa: boolean) => s.interruptor ?? !longa;
export interface Interruptor { /** Em `planta.salas`. */ sala: number; /** Quem alcança; `null` para o narrador. */ token: string | null; ligada: boolean; cor: string }

/**
 * Em que portas a lâmpada aparece. Para quem joga, a da sala em que o token
 * está, a até 2,5 m da porta; para o narrador, as das salas escolhidas.
 * Numa cena com a luz como sempre foi, não há interruptor nenhum.
 */
export function interruptoresDaLuz(l: LuzDaCena, planta: Planta, quem: { tokens: readonly { id: string; centro: P }[] } | { salas: readonly number[] }): Map<string, Interruptor> {
  const out = new Map<string, Interruptor>();
  if ("tokens" in quem ? !lugarMexido(l) : !l.energia) return out;
  const salas = planta.salas.map(({ sala, longa }) => { const s = luzDaSala(l, sala); return { tem: temInterruptor(s, longa), ligada: l.energia && s.nivel > 0, cor: s.cor }; });
  const por = (vao: string, sala: number, token: string | null) => out.set(vao, { sala, token, ligada: salas[sala].ligada, cor: salas[sala].cor });
  const tokens = "tokens" in quem ? quem.tokens.map((t) => ({ ...t, sala: salaDoPonto(planta, t.centro) })).filter((t) => t.sala !== FORA && salas[t.sala].tem) : [];
  for (const v of planta.vaos) {
    if ("salas" in quem) { const k = v.lados.find((s) => s !== FORA && salas[s].tem && quem.salas.includes(s)); if (k !== undefined) por(v.id, k, null); continue; }
    let perto = ALCANCE_PORTA_M, melhor: (typeof tokens)[number] | null = null;
    for (const t of tokens) {
      const d = Math.hypot(t.centro.x - v.meio.x, t.centro.y - v.meio.y) / METRO;
      if (v.lados.includes(t.sala) && d <= perto) { perto = d; melhor = t; }
    }
    if (melhor) por(v.id, melhor.sala, melhor.id);
  }
  return out;
}

/** O ponto que marca a sala no que está guardado, ou o que passa a marcar. */
export const pontoDaSala = (l: LuzDaCena, alvo: { sala: Sala; dentro: P }): PontoAxial => luzDaSala(l, alvo.sala).ponto ?? arredondar(paraAxial(alvo.dentro));
/** O clique no interruptor. A sala continua guardada mesmo voltando ao normal: a lâmpada não some da porta. Igual a `vtt_usar_interruptor`. */
export function usarInterruptor(l: LuzDaCena, alvo: { sala: Sala; dentro: P }, ligar: boolean): LuzDaCena {
  const s = luzDaSala(l, alvo.sala), ponto = pontoDaSala(l, alvo);
  if (s.nivel > 0 === ligar) return l;
  const nova: LuzDeSala = { ...s, ponto, ...comNivel(ligar ? s.antes : 0)(s) };
  return { ...l, salas: s.ponto ? l.salas.map((x) => x.ponto === s.ponto ? nova : x) : [...l.salas, nova] };
}

/** Pontos do traço de `passo` em `passo` metros, com as duas pontas. */
export function pontosDoTraco(pontos: readonly P[], passo: number): P[] {
  if (pontos.length < 2) return [...pontos];
  let total = 0;
  for (let i = 1; i < pontos.length; i++) total += Math.hypot(pontos[i].x - pontos[i - 1].x, pontos[i].y - pontos[i - 1].y);
  const n = Math.max(1, Math.round(total / METRO / passo));
  return Array.from({ length: n + 1 }, (_, i) => noTraco(pontos, i / n));
}
export function noTraco(pontos: readonly P[], f: number): P {
  const trechos = pontos.slice(1).map((p, i) => Math.hypot(p.x - pontos[i].x, p.y - pontos[i].y));
  let falta = trechos.reduce((s, t) => s + t, 0) * lim(f);
  for (let i = 0; i < trechos.length; i++) {
    if (trechos[i] > 0 && falta <= trechos[i]) { const k = falta / trechos[i], a = pontos[i], b = pontos[i + 1]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
    falta -= trechos[i];
  }
  return pontos[pontos.length - 1];
}

const metros = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y) / METRO;
function daLuz(l: LuzNoLugar, p: P, segmentos: readonly Segmento[]): number {
  if (!l.forca) return 0;
  const alcance = l.lanterna ? l.raio - 0.5 : l.raio;
  let q = 0;
  for (const de of l.formato === "linha" ? pontosDoTraco(l.pontos, 1) : l.pontos) {
    const d = metros(de, p);
    if (d >= alcance) continue;
    if (l.formato === "cone" && d >= 0.6) {
      const a = Math.atan2(p.y - de.y, p.x - de.x) - l.direcao;
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > l.abertura / 2) continue;
    }
    const aqui = l.forca * Math.max(l.lanterna ? 0.3 : 0, 1 - (d / l.raio) ** 3);
    if (aqui > q && seVe(de, p, segmentos)) q = aqui;
  }
  return q;
}

/** Quanta luz há neste ponto, de 0 a 1: da sala, de um foco, de uma lanterna ou do que passa por um vão. */
export function quantaLuz(il: Iluminacao, p: P, segmentos: readonly Segmento[]): number {
  if (!il.emUso) return 1;
  const i = salaDoPonto(il.planta, p), forca = (k: number) => (k === FORA ? il.fora : il.salas[k]).forca;
  let q = forca(i);
  if (q >= 1) return 1;
  for (const l of il.luzes) q = Math.max(q, daLuz(l, p, segmentos));
  for (const v of il.planta.vaos) {
    const dx = p.x - v.meio.x, dy = p.y - v.meio.y, d = Math.hypot(dx, dy) / METRO;
    if (d >= 4.6) continue;
    const altura = (dx * v.normal.x + dy * v.normal.y) / METRO, lado = altura >= 0 ? 1 : -1, n = forca(v.lados[lado > 0 ? 1 : 0]);
    if (!n) continue;
    const l = metros(v.a, v.b), ux = (v.b.x - v.a.x) / l, uy = (v.b.y - v.a.y) / l;
    if (!v.aberta) {
      // Fresta por baixo da porta fechada.
      if (Math.abs(altura) < 0.7 && Math.abs(dx * ux + dy * uy) / (METRO * METRO) < l / 2) q = Math.max(q, 0.3);
      continue;
    }
    const chega = (1 - d / 6) * (n / 2);
    if (chega > q && [-0.4, 0, 0.4].some((k) => seVe({ x: v.meio.x + ux * k * l - v.normal.x * lado * 0.4 * METRO, y: v.meio.y + uy * k * l - v.normal.y * lado * 0.4 * METRO }, p, segmentos))) q = chega;
  }
  return q;
}
export const estaClaro = (il: Iluminacao, p: P, segmentos: readonly Segmento[]): boolean => quantaLuz(il, p, segmentos) >= CLARO;

export interface OlhoNoEscuro { de: P; veNoEscuro: boolean }
/** Já em linha de visão de algum destes olhos: a luz deixa ver o ponto? */
export function luzDeixaVer(il: Iluminacao, olhos: readonly OlhoNoEscuro[], p: P, segmentos: readonly Segmento[]): boolean {
  return !il.emUso || olhos.some((o) => (o.veNoEscuro || metros(o.de, p) <= PERTO_NO_ESCURO) && seVe(o.de, p, segmentos)) || estaClaro(il, p, segmentos);
}
/** Quem carrega luz acesa se entrega de longe. */
export const levaLuz = (il: Iluminacao, token: string): boolean => il.luzes.some((l) => l.token === token && l.forca > 0);
