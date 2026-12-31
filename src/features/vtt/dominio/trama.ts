/**
 * A MALHA DE UMA TRAMA: espaços, trilhas, elementos e níveis.
 *
 * Módulo puro, compartilhado por quem monta (narrador), por quem joga
 * (tecelão) e pelo servidor, que decide o que cada um pode ver. Cada
 * célula da malha é um espaço. Uma trilha é guardada espaço por espaço,
 * como foi desenhada: o sistema nunca troca o caminho por outro.
 */
import { CLASSES_TRAMA, type ClasseTramaV12 } from "../../../lib/rulesetV12/trama";

export type TipoElemento = "ent" | "tra" | "blo" | "ace" | "dad" | "reg" | "sis" | "uni" | "sen" | "adm";
export type Espaco = [number, number];
/** Ponto do mapa físico, em células (com fração). */
export interface PontoDoMapa { q: number; r: number }

/** O que um Nó de Sistema Integrado ou de Unidade Autônoma opera no mapa. */
export type LigacaoMapa =
  | { k: "porta"; id: string }
  /** `p` é o ponto de dentro da sala, a mesma chave que a luz da cena usa. */
  | { k: "sala"; p: PontoDoMapa }
  | { k: "foco"; id: string }
  | { k: "camera"; id: string; n: string; p: PontoDoMapa; dir: number }
  | { k: "token"; id: string };

export interface ElementoTrama {
  t: TipoElemento;
  c: Espaco;
  n: string;
  cd?: number;
  /** Este Bloqueio (ou Transição) separa dois níveis. */
  muro?: boolean;
  /** Sentinela ou Admin que ainda não se mostrou. */
  oc?: boolean;
  /** Ponto de Acesso: onde ele fica no mapa físico. */
  ponto?: PontoDoMapa | null;
  liga?: LigacaoMapa[];
  /** Nó de Dados: o que está guardado aqui. */
  doc?: { id: string; n: string } | null;
}

export interface MalhaTrama {
  els: Record<string, ElementoTrama>;
  trs: [Espaco, Espaco][];
  cons: [string, string][];
}

export const FAMILIA: Record<TipoElemento, string> = {
  tra: "Transição", ent: "Ponto de Acesso", blo: "Bloqueio", ace: "Nó de Acesso", dad: "Nó de Dados", reg: "Nó de Registros",
  sis: "Nó de Sistema Integrado", uni: "Nó de Unidade Autônoma", sen: "Sentinela", adm: "Admin",
};
export const FAMILIA_CURTA: Record<TipoElemento, string> = { ...FAMILIA, sis: "Sistema Integrado", uni: "Unidade Autônoma" };
/** Nome com que cada peça nasce. */
export const NOME_INICIAL: Record<TipoElemento, string> = {
  ent: "Entrada", ace: "Acesso", dad: "Dados", reg: "Registros", sis: "Sistema", uni: "Unidade", blo: "Bloqueio", tra: "Transição", sen: "Sentinela", adm: "Admin",
};

export const ehDefesa = (t: TipoElemento) => t === "sen" || t === "adm";
export const ehNo = (t: TipoElemento) => t === "ace" || t === "dad" || t === "reg" || t === "sis" || t === "uni";
const temCd = (t: TipoElemento) => ehNo(t) || t === "blo";

// ── espaços ─────────────────────────────────────────────────────────
const R3 = Math.sqrt(3) / 2;
export const chave = (c: Espaco) => c[0] + "," + c[1];
export const espacoDe = (k: string): Espaco => k.split(",").map(Number) as Espaco;
export const mesmo = (a: Espaco, b: Espaco) => a[0] === b[0] && a[1] === b[1];
/** Centro do espaço, com `d` pontos entre dois vizinhos. */
export const xy = (c: Espaco, d: number): [number, number] => [d * (c[0] + c[1] / 2), d * R3 * c[1]];
export const distancia = (a: Espaco, b: Espaco) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[0] + a[1] - b[0] - b[1])) / 2;
const DIRECOES: Espaco[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

/** Espaço sob um ponto da malha (em pontos, com a origem em 0,0). */
export function espacoEm(x: number, y: number, d: number): Espaco {
  const b = y / (d * R3), a = x / d - b / 2;
  return arredonda(a, b);
}
function arredonda(a: number, b: number): Espaco {
  const s = -a - b;
  let A = Math.round(a), B = Math.round(b);
  const S = Math.round(s), da = Math.abs(A - a), db = Math.abs(B - b), ds = Math.abs(S - s);
  if (da > db && da > ds) A = -B - S; else if (db > ds) B = -A - S;
  return [A + 0, B + 0];
}

/** Espaços atravessados por uma linha reta. */
export function reta(a: Espaco, b: Espaco): Espaco[] {
  const n = distancia(a, b);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = n ? i / n : 0;
    return arredonda(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
  });
}

/**
 * O caminho é o rastro da mão, com as regras do arrasto de token da mesa
 * (`arrastoToken.ts`): cresce por onde a mão passou, voltar por cima
 * corta, e quina de tremor sai. `fixos` protege o que um clique já fixou.
 */
export function rastroDaMao(rota: readonly Espaco[], c: Espaco, fixos = 0): Espaco[] {
  let r = rota.slice();
  for (const p of reta(r[r.length - 1], c).slice(1)) {
    const i = r.findIndex((q) => mesmo(q, p));
    if (i >= 0) r = r.slice(0, i + 1); else r.push(p);
  }
  const s: Espaco[] = [];
  for (const p of r) {
    while (s.length >= 2 && s.length > fixos && distancia(s[s.length - 2], p) <= 1) s.pop();
    s.push(p);
  }
  return s;
}

/** Trecho direto entre dois espaços, em no máximo duas direções da malha. */
export function trecho(a: Espaco, b: Espaco): Espaco[] {
  let [q, r] = a;
  const saida: Espaco[] = [[q, r]], dq = b[0] - q, dr = b[1] - r, sg = Math.sign;
  const anda = (x: number, y: number, n: number) => { for (let i = 0; i < n; i++) { q += x; r += y; saida.push([q, r]); } };
  if (dq && dr && sg(dq) !== sg(dr)) {
    const m = Math.min(Math.abs(dq), Math.abs(dr));
    anda(sg(dq), sg(dr), m); anda(sg(dq), 0, Math.abs(dq) - m); anda(0, sg(dr), Math.abs(dr) - m);
  } else { anda(0, sg(dr), Math.abs(dr)); anda(sg(dq), 0, Math.abs(dq)); }
  return saida;
}

// ── grade: quem é vizinho de quem e onde fica cada elemento ─────────
export interface Grade {
  viz: Record<string, Record<string, 1>>;
  /** Elemento parado em cada espaço. Defesas andam pela malha e não ocupam. */
  em: Record<string, string>;
}
export function gradeDe(m: Pick<MalhaTrama, "els" | "trs">): Grade {
  const viz: Grade["viz"] = {}, em: Grade["em"] = {};
  for (const [a, b] of m.trs) { const x = chave(a), y = chave(b); (viz[x] ??= {})[y] = 1; (viz[y] ??= {})[x] = 1; }
  for (const [id, e] of Object.entries(m.els)) if (!ehDefesa(e.t)) { const k = chave(e.c); em[k] = id; viz[k] ??= {}; }
  return { viz, em };
}
const grau = (g: Grade, k: string) => Object.keys(g.viz[k] ?? {}).length;

export type Alcance = Record<string, { d: number; p: string | null }>;
/** Distância, em espaços, até tudo que dá para alcançar sem passar por `fechado`. */
export function alcance(g: Grade, de: string, fechado: (k: string) => boolean): Alcance {
  const v: Alcance = { [de]: { d: 0, p: null } }, fila = [de];
  for (let i = 0; i < fila.length; i++) for (const n of Object.keys(g.viz[fila[i]] ?? {})) {
    if (v[n] || fechado(n)) continue;
    v[n] = { d: v[fila[i]].d + 1, p: fila[i] }; fila.push(n);
  }
  return v;
}
export function caminhoAte(v: Alcance, k: string): string[] {
  const r: string[] = [];
  for (let p: string | null = k; p; p = v[p].p) r.unshift(p);
  return r;
}

// ── níveis ──────────────────────────────────────────────────────────
/** Nível de cada espaço: quantas divisas há, no mínimo, até um Ponto de Acesso. */
export function niveisDe(m: MalhaTrama, g: Grade = gradeDe(m)): Record<string, number> {
  const nv: Record<string, number> = {}, fila: string[] = [];
  const muro = (k: string) => (g.em[k] && m.els[g.em[k]].muro ? 1 : 0);
  for (const e of Object.values(m.els)) if (e.t === "ent") { const k = chave(e.c); nv[k] = 1; fila.push(k); }
  for (let i = 0; i < fila.length; i++) for (const n of Object.keys(g.viz[fila[i]] ?? {})) {
    const v = nv[fila[i]] + muro(fila[i]);
    if (nv[n] == null || v < nv[n]) { nv[n] = v; fila.push(n); }
  }
  return nv;
}
/** Cada trecho entre divisas, numerado. */
export function regioesDe(m: MalhaTrama, g: Grade, nv: Record<string, number>): { de: Record<string, number>; total: number } {
  const de: Record<string, number> = {}, muro = (k: string) => !!g.em[k] && !!m.els[g.em[k]].muro;
  let total = 0;
  for (const k of Object.keys(nv)) {
    if (de[k] != null || muro(k)) continue;
    de[k] = ++total;
    const fila = [k];
    for (let i = 0; i < fila.length; i++) for (const b of Object.keys(g.viz[fila[i]] ?? {})) if (de[b] == null && !muro(b)) { de[b] = total; fila.push(b); }
  }
  return { de, total };
}
/** O espaço com nível mais perto deste. */
export function maisPerto(de: Record<string, unknown>, c: Espaco): string | undefined {
  const [x, y] = xy(c, 1);
  let melhor: string | undefined, dm = Infinity;
  for (const k of Object.keys(de)) { const p = xy(espacoDe(k), 1), d = Math.hypot(p[0] - x, p[1] - y); if (d < dm) { dm = d; melhor = k; } }
  return melhor;
}
export function nivelEm(nv: Record<string, number>, c: Espaco): number {
  return nv[chave(c)] ?? nv[maisPerto(nv, c) ?? ""] ?? 1;
}

// ── edição. As funções abaixo mudam a malha que recebem: use `editar`.
export const editar = <T extends MalhaTrama>(m: T, fn: (m: T) => void): T => { const n = structuredClone(m); fn(n); return n; };

export function ligarTrilha(m: MalhaTrama, rota: readonly Espaco[]): void {
  const ja = new Set(m.trs.flatMap(([a, b]) => [chave(a) + "|" + chave(b), chave(b) + "|" + chave(a)]));
  rota.slice(1).forEach((c, i) => {
    const a = chave(rota[i]), b = chave(c);
    if (a === b || ja.has(a + "|" + b)) return;
    ja.add(a + "|" + b); ja.add(b + "|" + a); m.trs.push([rota[i], c]);
  });
}
export function cortarTrilha(m: MalhaTrama, rota: readonly Espaco[]): void {
  const x = new Set<string>();
  rota.slice(1).forEach((c, i) => { const a = chave(rota[i]), b = chave(c); x.add(a + "|" + b); x.add(b + "|" + a); });
  m.trs = m.trs.filter(([a, b]) => !x.has(chave(a) + "|" + chave(b)));
}
/** De um espaço, seguindo por um vizinho, até o próximo cruzamento, elemento ou ponta. */
function ramo(g: Grade, k: string, n: string): Espaco[] {
  const r = [k, n];
  while (!g.em[r[r.length - 1]] && grau(g, r[r.length - 1]) === 2) {
    const u = r[r.length - 1], v = Object.keys(g.viz[u]).find((q) => q !== r[r.length - 2])!;
    const volta = r.includes(v);
    r.push(v);
    if (volta) break;
  }
  return r.map(espacoDe);
}
export const ramosDe = (g: Grade, k: string): Espaco[][] => Object.keys(g.viz[k] ?? {}).map((q) => ramo(g, k, q));

/** Alguma peça (que não seja defesa) já está neste espaço? */
export const ocupado = (m: MalhaTrama, c: Espaco, fora?: string) =>
  Object.entries(m.els).some(([id, e]) => id !== fora && !ehDefesa(e.t) && mesmo(e.c, c));

function desvia(a: Espaco, b: Espaco, usa: Set<string>): Espaco[] | null {
  const veio: Record<string, Espaco | null> = { [chave(a)]: null }, fila = [a], fim = chave(b);
  for (let i = 0; i < fila.length && i < 900; i++) for (const [x, y] of DIRECOES) {
    const u = fila[i], w: Espaco = [u[0] + x, u[1] + y], k = chave(w);
    if (k in veio || (usa.has(k) && k !== fim)) continue;
    veio[k] = u;
    if (k === fim) { const r = [w]; for (let p: Espaco | null = u; p; p = veio[chave(p)]) r.unshift(p); return r; }
    fila.push(w);
  }
  return null;
}
/** Peça no meio de trilhas: só o trecho colado nela acompanha, o resto do desenho fica. */
function refaz(m: MalhaTrama, id: string, c: Espaco): void {
  const e = m.els[id], g = gradeDe(m), rs = ramosDe(g, chave(e.c));
  rs.forEach((r) => cortarTrilha(m, r));
  e.c = c;
  const usa = new Set([...Object.keys(gradeDe(m).viz), chave(c)]);
  const partes = rs.map((r) => {
    const u = r.length - 1;
    let i = 1;
    for (let j = 2; j <= u; j++) if (distancia(c, r[j]) < distancia(c, r[i])) i = j;
    while (i < u && distancia(c, r[i + 1]) === distancia(c, r[i])) i++;
    return r.slice(i);
  });
  partes.forEach((r) => r.forEach((p) => usa.add(chave(p))));
  for (const r of partes) {
    const a = r[0], livre = (t: Espaco[]) => t.slice(1, -1).every((p) => !usa.has(chave(p)));
    const t = [trecho(c, a), trecho(a, c).reverse(), reta(c, a)].find(livre) ?? desvia(c, a, usa) ?? trecho(c, a);
    t.forEach((p) => usa.add(chave(p)));
    ligarTrilha(m, [...t, ...r.slice(1)]);
  }
}
/** Ponta de uma trilha: arrasta como um token, com a trilha atrás. `null` quando a peça está no meio. */
export function pontaDe(m: MalhaTrama, id: string): Espaco[] | null {
  const e = m.els[id], g = gradeDe(m), k = chave(e.c);
  if (grau(g, k) !== 1 || (ehDefesa(e.t) && g.em[k])) return null;
  return ramo(g, k, Object.keys(g.viz[k])[0]).reverse();
}
/** Leva a peça até `c`. Com `ponta`, a trilha dela segue `rota`. `false` = o lugar não serve. */
export function moverElemento(m: MalhaTrama, id: string, c: Espaco, ponta?: Espaco[] | null, rota?: Espaco[] | null): boolean {
  const e = m.els[id];
  if (!e) return false;
  if (ponta && rota) {
    const r = rota.slice();
    while (r.length > 1 && ocupado(m, r[r.length - 1], id)) r.pop();
    const f = r[r.length - 1];
    if (r.length < 2 || mesmo(f, e.c)) return false;
    cortarTrilha(m, ponta); ligarTrilha(m, r); e.c = f;
    return true;
  }
  if (mesmo(e.c, c) || (!ehDefesa(e.t) && ocupado(m, c, id))) return false;
  if (ehDefesa(e.t)) e.c = c; else refaz(m, id, c);
  return true;
}

/** Uma divisa neste espaço: o Bloqueio que já está ali passa a dividir, ou nasce uma Transição. */
export function dividir(m: MalhaTrama, c: Espaco, id: string): string {
  const e = gradeDe(m).em[chave(c)];
  if (e) { m.els[e].muro = true; return e; }
  m.els[id] = { t: "tra", c, n: NOME_INICIAL.tra, muro: true };
  return id;
}
/** Dividir aqui faz mesmo nascer um nível? */
export function criaNivel(m: MalhaTrama, c: Espaco): boolean {
  const g = gradeDe(m), e = g.em[chave(c)];
  if (!g.viz[chave(c)] || (e && (m.els[e].t !== "blo" || m.els[e].muro))) return false;
  const conta = (t: MalhaTrama) => { const h = gradeDe(t); return regioesDe(t, h, niveisDe(t, h)).total; };
  return conta(editar(m, (t) => { dividir(t, c, "x"); })) > conta(m);
}
/** Onde um nível pode começar, perto deste ponto da malha. */
export function corteEm(m: MalhaTrama, x: number, y: number, d: number): Espaco | null {
  const de = (k: string) => { const p = xy(espacoDe(k), d); return Math.hypot(p[0] - x, p[1] - y); };
  const k = Object.keys(gradeDe(m).viz).filter((q) => de(q) < 90).sort((a, b) => de(a) - de(b)).find((q) => criaNivel(m, espacoDe(q)));
  return k ? espacoDe(k) : null;
}

/** Cabe uma peça nova aqui? Num espaço da trilha ela já nasce ligada; `solto` espera um segundo clique. */
export function vagaEm(m: MalhaTrama, c: Espaco): { c: Espaco; solto: boolean } | null {
  const g = gradeDe(m), k = chave(c);
  if (g.em[k] || Object.values(m.els).some((e) => distancia(e.c, c) < 2 && (!g.viz[k] || ehDefesa(e.t)))) return null;
  return { c, solto: !g.viz[k] };
}
/** Direção vazia para puxar a próxima trilha, longe do nome da peça. */
export function direcaoLivre(m: MalhaTrama, de: string, nomeEmCima: boolean): Espaco {
  const c = m.els[de].c, g = gradeDe(m);
  const dirs: Espaco[] = nomeEmCima ? [[1, 0], [0, 1], [-1, 1], [-1, 0], [1, -1], [0, -1]] : [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [-1, 1]];
  return dirs.find((v) => !g.viz[chave([c[0] + v[0], c[1] + v[1]])]) ?? [1, 0];
}
export function novoId(m: MalhaTrama): string {
  let n = 0;
  for (const id of Object.keys(m.els)) { const v = /^n(\d+)$/.exec(id); if (v) n = Math.max(n, Number(v[1])); }
  return "n" + (n + 1);
}
export function novoElemento(t: TipoElemento, c: Espaco, cd: number): ElementoTrama {
  return { t, c, n: NOME_INICIAL[t], ...(ehDefesa(t) ? { oc: true } : temCd(t) ? { cd } : t === "tra" ? { muro: true } : {}) };
}
export function removerElemento(m: MalhaTrama, id: string): void {
  m.cons = m.cons.filter((x) => !x.includes(id));
  delete m.els[id];
}

// ── Tramas prontas para começar ─────────────────────────────────────
export type ModeloTrama = ClasseTramaV12 | "controle";
export const MODELOS_TRAMA: { id: ModeloTrama; nome: string; classe: ClasseTramaV12 }[] = [
  { id: "civil", nome: "Civil", classe: "civil" }, { id: "corporativa", nome: "Corporativa", classe: "corporativa" },
  { id: "imperial", nome: "Imperial", classe: "imperial" }, { id: "controle", nome: "De controle", classe: "civil" },
];
export function tramaNova(modelo: ModeloTrama): { classe: ClasseTramaV12; malha: MalhaTrama } {
  const classe = MODELOS_TRAMA.find((x) => x.id === modelo)?.classe ?? "civil", { cd } = CLASSES_TRAMA[classe];
  const e = (t: TipoElemento, c: Espaco, mais: Partial<ElementoTrama> = {}): ElementoTrama => ({ ...novoElemento(t, c, cd), ...mais });
  const malha: MalhaTrama = { els: {}, trs: [], cons: [] };
  const passa = (...ps: Espaco[]) => ps.slice(1).forEach((p, i) => ligarTrilha(malha, trecho(ps[i], p)));
  if (modelo === "controle") {
    // Capítulo 20, Tramas de Controle: Entrada, Bloqueio e Núcleo com Acesso, Registros e uma Unidade.
    malha.els = { n1: e("ent", [0, 0]), n2: e("blo", [4, 0]), n3: e("ace", [10, -3]), n4: e("uni", [9, 0]), n5: e("reg", [7, 3]) };
    passa([0, 0], [4, 0]); passa([4, 0], [6, 0], [9, 0]); passa([6, 0], [10, -3]); passa([6, 0], [7, 3]);
  } else {
    malha.els = { n1: e("ent", [0, 0]), n2: e("blo", [5, 0], { muro: true }), n3: e("dad", [10, 0]) };
    passa([0, 0], [5, 0], [10, 0]);
  }
  return { classe, malha };
}
/** Trocar a classe leva junto as CDs que ainda eram a da classe. */
export function trocarClasse(m: MalhaTrama, de: ClasseTramaV12, para: ClasseTramaV12): MalhaTrama {
  return editar(m, (n) => { for (const e of Object.values(n.els)) if (e.cd === CLASSES_TRAMA[de].cd) e.cd = CLASSES_TRAMA[para].cd; });
}

// ── leitura do que vem de fora ──────────────────────────────────────
export const LIMITE_ELEMENTOS = 200, LIMITE_TRECHOS = 4000, LIMITE_ESPACO = 2000;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const lerEspaco = (v: unknown): Espaco | null =>
  Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && Math.abs(n) <= LIMITE_ESPACO) ? [v[0] + 0, v[1] + 0] : null;
const lerPonto = (v: unknown): PontoDoMapa | null => (obj(v) && num(v.q, -1e4, 1e4) && num(v.r, -1e4, 1e4) ? { q: v.q as number, r: v.r as number } : null);
const ID = /^[A-Za-z0-9_-]{1,64}$/;

function lerLigacao(v: unknown): LigacaoMapa | null {
  if (!obj(v)) return null;
  const id = typeof v.id === "string" && ID.test(v.id) ? v.id : null, p = lerPonto(v.p);
  if (v.k === "sala") return p ? { k: "sala", p } : null;
  if (!id) return null;
  if (v.k === "porta" || v.k === "foco" || v.k === "token") return { k: v.k, id };
  if (v.k === "camera" && p && num(v.dir, -720, 720)) return { k: "camera", id, n: texto(v.n, 60), p, dir: v.dir as number };
  return null;
}
/** Uma malha que não faz sentido vira erro, nunca meia malha. `null` = recusada. */
export function lerMalha(v: unknown): MalhaTrama | null {
  if (!obj(v) || !obj(v.els) || !Array.isArray(v.trs) || !Array.isArray(v.cons)) return null;
  const entradas = Object.entries(v.els);
  if (entradas.length > LIMITE_ELEMENTOS || v.trs.length > LIMITE_TRECHOS) return null;
  const els: MalhaTrama["els"] = {};
  for (const [id, e] of entradas) {
    if (!ID.test(id) || !obj(e) || typeof e.t !== "string" || !Object.hasOwn(FAMILIA, e.t)) return null;
    const c = lerEspaco(e.c), t = e.t as TipoElemento;
    if (!c) return null;
    const x: ElementoTrama = { t, c, n: texto(e.n, 60) };
    if (temCd(t)) x.cd = num(e.cd, 1, 60) ? Math.trunc(e.cd as number) : CLASSES_TRAMA.civil.cd;
    if ((t === "blo" || t === "tra") && e.muro === true) x.muro = true;
    if (ehDefesa(t) && e.oc === true) x.oc = true;
    if (t === "ent" && lerPonto(e.ponto)) x.ponto = lerPonto(e.ponto);
    if ((t === "sis" || t === "uni") && Array.isArray(e.liga)) { const l = e.liga.slice(0, 40).map(lerLigacao).filter((q): q is LigacaoMapa => !!q); if (l.length) x.liga = l; }
    if (t === "dad" && obj(e.doc) && typeof e.doc.id === "string" && ID.test(e.doc.id)) x.doc = { id: e.doc.id, n: texto(e.doc.n, 120) };
    els[id] = x;
  }
  const m: MalhaTrama = { els, trs: [], cons: [] };
  for (const t of v.trs) {
    const a = Array.isArray(t) ? lerEspaco(t[0]) : null, b = Array.isArray(t) ? lerEspaco(t[1]) : null;
    if (!a || !b || distancia(a, b) !== 1) return null;
    m.trs.push([a, b]);
  }
  for (const c of v.cons) if (Array.isArray(c) && c.length === 2 && els[c[0]] && els[c[1]] && c[0] !== c[1] && !m.cons.some((x) => x.includes(c[0]) && x.includes(c[1]))) m.cons.push([c[0], c[1]]);
  return m;
}
/** A mesma ligação? Serve para ligar e desligar com um clique. */
export function mesmaLigacao(a: LigacaoMapa, b: LigacaoMapa): boolean {
  if (a.k !== b.k) return false;
  return a.k === "sala" ? a.p.q === (b as typeof a).p.q && a.p.r === (b as typeof a).p.r : (a as { id: string }).id === (b as { id: string }).id;
}
