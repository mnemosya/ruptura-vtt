/**
 * DO QUE A MALHA É AO QUE APARECE NA TELA: onde fica cada espaço, trilha,
 * nome, divisa e nível, em pontos. Módulo puro, usado pela janela de quem
 * monta, pela tela de quem está em Sessão e pela janela de quem assiste.
 */
import { chave, espacoDe, xy, type Espaco, type Grade, type TipoElemento } from "./trama";

/** Distâncias do desenho. A malha tem `d` pontos entre dois espaços vizinhos. */
export interface MedidasTrama {
  d: number;
  /** Raio do elemento, distância até o nome e fim do nome (onde a divisa volta a aparecer). */
  el: number; lab: number; fim: number;
  /** Altura da divisa, subida do título do nível e halo do nível. */
  mu: number; nv: number; rx: number; ry: number; mx: number; my: number;
  /** Largura média da letra do nome e do subtítulo, e altura do bloco. */
  f1: number; f2: number; lh: number;
}
export const GRANDE: MedidasTrama = { d: 72, el: 32, lab: 42, fim: 80, mu: 292, nv: 122, rx: 300, ry: 230, mx: 170, my: 165, f1: 8.4, f2: 7.4, lh: 38 };
export const MINI: MedidasTrama = { d: 42, el: 24, lab: 31, fim: 66, mu: 190, nv: 82, rx: 150, ry: 124, mx: 92, my: 90, f1: 7.2, f2: 6.8, lh: 31 };

const R3 = Math.sqrt(3) / 2;
const n1 = (v: number) => v.toFixed(1);
const linha = (ps: readonly (readonly [number, number])[]) => "M" + ps.map((p) => p.map(n1).join(" ")).join("L");

/** O azulejo de hexágonos do fundo, um por espaço da malha. */
export function azulejo({ d }: MedidasTrama): { w: number; h: number; d: string } {
  const a = d / Math.sqrt(3), h = 2 * d * R3;
  const p = ([x, y]: readonly [number, number]) => `M${x} ${y - a}L${x + d / 2} ${y - a / 2}V${y + a / 2}L${x} ${y + a}L${x - d / 2} ${y + a / 2}V${y - a / 2}Z`;
  return { w: d, h, d: ([[0, 0], [d, 0], [d / 2, h / 2], [0, h], [d, h]] as const).map(p).join("") };
}

export interface PecaDaMalha { t: TipoElemento | null; c: Espaco; nv: number; muro?: boolean }
export interface NomeDaPeca { nome: string; sub: string; cor?: "" | "am" | "ve" | "vv" | "dg"; aberta?: boolean }

export interface EntradaDesenho {
  medidas: MedidasTrama;
  pecas: Record<string, PecaDaMalha>;
  grade: Grade;
  /** Este espaço já pode ser visto? */
  vista: (k: string) => boolean;
  nome: (id: string) => NomeDaPeca;
  nivelDe: (c: Espaco) => number;
  /** Trecho entre divisas; dois trechos do mesmo nível ganham títulos separados. */
  regiaoDe?: (c: Espaco) => number;
  /** Espaços que outra coisa cobre (o avatar, uma defesa). */
  cobertos?: ReadonlySet<string>;
  rota?: readonly string[];
  conexoes?: readonly (readonly [string, string])[];
  /** Outras coisas com nome sobre a malha: entram na conta de onde cada nome cabe. */
  outros?: readonly { id: string; x: number; y: number; nome: string; sub: string }[];
  /** Limite de cima dos títulos de nível, para não saírem da janela. */
  topo?: number; tituloMin?: number;
}
export interface NivelDesenhado { chave: string; n: number; c: Espaco; x: number; y: number; rx: number; ry: number; tx: number; ty: number }
export type CorDaDivisa = "ativa" | "aberta" | "transicao";
export interface DesenhoDaTrama {
  niveis: NivelDesenhado[];
  divisas: { x: number; y: number; h: number; cor: CorDaDivisa; sobe: boolean }[];
  linhas: string[];
  rota: string | null;
  espacos: { k: string; x: number; y: number; naRota: boolean }[];
  pecas: { id: string; x: number; y: number }[];
  nomes: { id: string; x: number; y: number; emCima: boolean; nome: string; sub: string; cor: string }[];
  conexoes: string[];
  /** O nome desta peça ficou em cima dela? */
  emCima: Record<string, boolean>;
}

type Caixa = [number, number, number, number, string?];
const cobre = (a: Caixa, b: Caixa) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** O nome vai para cima ou para baixo, onde não cobre nada. */
function posicaoDosNomes(T: MedidasTrama, itens: readonly { id: string; x: number; y: number; nome: string; sub: string }[], obstaculos: readonly Caixa[]): Record<string, boolean> {
  const feitos: Caixa[] = [], cima: Record<string, boolean> = {};
  for (const i of itens) {
    const w = Math.max(i.nome.length * T.f1, i.sub.length * T.f2) / 2 + 5;
    const caixa = (c: boolean): Caixa => [i.x - w, c ? i.y - T.lab - T.lh : i.y + T.lab, i.x + w, c ? i.y - T.lab : i.y + T.lab + T.lh];
    const custo = (c: boolean) => [...obstaculos.filter((q) => q[4] !== i.id), ...feitos].reduce((n, q) => n + cobre(caixa(c), q), 0) + (c ? 1 : 0);
    cima[i.id] = custo(true) < custo(false);
    feitos.push(caixa(cima[i.id]));
  }
  return cima;
}

export function desenharTrama(o: EntradaDesenho): DesenhoDaTrama {
  const { medidas: T, grade: g } = o, em = (c: Espaco) => xy(c, T.d);
  const pecas = Object.entries(o.pecas), ocupados = new Set(pecas.map(([, e]) => chave(e.c)));
  const cels = Object.keys(g.viz).filter((k) => o.vista(k) && !ocupados.has(k) && !o.cobertos?.has(k)), naRota = new Set(o.rota ?? []);

  const linhas: string[] = [], aparece = (k: string) => o.vista(k) || ocupados.has(k);
  for (const a of Object.keys(g.viz)) for (const b of Object.keys(g.viz[a]))
    if (a < b && aparece(a) && aparece(b) && (o.vista(a) || o.vista(b))) linhas.push(linha([em(espacoDe(a)), em(espacoDe(b))]));

  const trechos = new Map<number, { n: number; c: Espaco; x0: number; x1: number; y0: number; y1: number }>();
  const junta = (n: number, c: Espaco) => {
    const [x, y] = em(c), r = o.regiaoDe ? o.regiaoDe(c) : n;
    const b = trechos.get(r) ?? { n, c, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
    trechos.set(r, b);
  };
  for (const [, e] of pecas) if (!e.muro) junta(e.nv, e.c);
  for (const k of cels) junta(o.nivelDe(espacoDe(k)), espacoDe(k));
  const altura = new Map<NivelDesenhado, number>();
  const niveis = [...trechos].map(([r, b]) => {
    const n: NivelDesenhado = {
      chave: String(r), n: b.n, c: b.c, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2,
      rx: Math.max(T.rx, (b.x1 - b.x0) / 2 + T.mx), ry: Math.max(T.ry, (b.y1 - b.y0) / 2 + T.my),
      tx: b.x0 - T.el + 2, ty: Math.max(o.tituloMin ?? -Infinity, (o.topo ?? b.y0) - T.nv),
    };
    altura.set(n, b.y0);
    return n;
  }).sort((a, b) => a.tx - b.tx);
  niveis.forEach((n, i) => { if (niveis.slice(0, i).some((q) => Math.abs(q.tx - n.tx) < 84 && Math.abs(q.ty - n.ty) < 26)) n.ty = altura.get(n)! - T.nv; });

  const caixa = (c: Espaco, m: number, id: string): Caixa => { const [x, y] = em(c); return [x - m, y - m, x + m, y + m, id]; };
  const nomes = pecas.map(([id, e]) => { const [x, y] = em(e.c); return { id, x, y, muro: !!e.muro, t: e.t, ...o.nome(id) }; }).filter((i) => i.nome);
  const emCima = posicaoDosNomes(T, [...nomes, ...(o.outros ?? [])], [
    ...pecas.map(([id, e]) => caixa(e.c, T.el - 2, id)), ...cels.map((k) => caixa(espacoDe(k), 7, k)),
    ...(o.outros ?? []).map((i): Caixa => [i.x - 20, i.y - 20, i.x + 20, i.y + 20, i.id]),
  ]);
  const divisas = nomes.filter((i) => i.muro).flatMap((i) => {
    const cor: CorDaDivisa = i.aberta ? "aberta" : i.t === "tra" ? "transicao" : "ativa", ci = emCima[i.id] ? T.fim : T.el, ba = emCima[i.id] ? T.el : T.fim;
    return [{ x: i.x - 1, y: i.y - T.mu, h: T.mu - ci, cor, sobe: true }, { x: i.x - 1, y: i.y + ba, h: T.mu - ba, cor, sobe: false }];
  });
  const rota = (o.rota ?? []).map((k) => em(espacoDe(k)));
  return {
    niveis, divisas, linhas, emCima, rota: rota.length > 1 ? linha(rota) : null,
    espacos: cels.map((k) => { const [x, y] = em(espacoDe(k)); return { k, x, y, naRota: naRota.has(k) }; }),
    pecas: pecas.map(([id, e]) => { const [x, y] = em(e.c); return { id, x, y }; }),
    nomes: nomes.map((i) => ({ id: i.id, x: i.x, y: i.y + (emCima[i.id] ? -T.lab : T.lab), emCima: emCima[i.id], nome: i.nome, sub: i.sub, cor: i.cor ?? "" })),
    conexoes: (o.conexoes ?? []).filter(([a, b]) => o.pecas[a] && o.pecas[b]).map(([a, b]) => linha([em(o.pecas[a].c), em(o.pecas[b].c)])),
  };
}
