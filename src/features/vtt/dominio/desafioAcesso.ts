/**
 * Desafio de Acesso na porta — modelo e desenho, sem DOM nem rede.
 *
 * Regra: livro 1.5, capítulo 19 (Acessos e Segurança); o motor puro está
 * em `src/lib/rulesetV12/accessChallenge.ts`. Aqui fica o que a mesa usa:
 * a forma do desafio como o banco o entrega (o Código só vem para o
 * narrador), os modelos de porta e a geometria do Caminho.
 */
import {
  accessAttemptsPerAction, countermeasureBlocksAccess, formatAccessCode, rollAccessCode,
  type AccessCountermeasureV12, type AccessReadingV12, type DirectionalFeedbackV12,
} from "../../../lib/rulesetV12/accessChallenge";

export type Contramedida = AccessCountermeasureV12;
export type LeituraAcesso = AccessReadingV12;

export interface OperadorLeitura { id: string; nome: string; sigla: string }

export interface LeituraFeita {
  /** Combinação apresentada, um valor por posição. */
  v: number[];
  op: OperadorLeitura;
  /** Quantas posições corretas. */
  n: number;
  /** Posição a posição: na Direcional para todos; na Confirmação, só para o narrador. */
  d?: DirectionalFeedbackV12[];
  /** A tentativa encerrou a ação: Tolerância antes e depois. */
  f?: { antes: number; depois: number };
}

/** O que só o narrador recebe. */
export interface SegredoDoDesafio {
  modelo: string;
  codigo: number[];
  contramedida: Contramedida;
  visivel: boolean;
  marcadorId: string | null;
}

export interface DesafioAcesso {
  /** O id da porta: cada porta tem no máximo um desafio. */
  id: string;
  mecanica: boolean;
  dados: number[];
  leitura: LeituraAcesso;
  toleranciaMax: number;
  tolerancia: number;
  superado: boolean;
  /** A Contramedida disparou e impede novas tentativas. */
  presa: boolean;
  /** Texto da Contramedida; `null` enquanto o jogador não sabe qual é. */
  contramedida: string | null;
  /** Valor das posições que o narrador revelou; 0 nas outras. */
  reveladas: number[];
  /** Valores que o narrador riscou, como "0-4" (posição-valor). */
  riscos: string[];
  leituras: LeituraFeita[];
  /** Ação de Acessar em curso, por token. */
  acoes: Record<string, { feitas: number; max: number }>;
  revision: number;
  narrador: SegredoDoDesafio | null;
}

/** O que se grava; só as chaves enviadas mudam. */
export interface DesafioGravado {
  modelo: string;
  mecanica: boolean;
  dados: number[];
  codigo: number[];
  leitura: LeituraAcesso;
  toleranciaMax: number;
  tolerancia: number;
  contramedida: Contramedida;
  contramedidaTexto: string;
  visivel: boolean;
  leituras: LeituraFeita[];
  acoes: DesafioAcesso["acoes"];
  /** Posições reveladas, de 1 em diante. */
  reveladas: number[];
  riscos: string[];
  marcadorId: string | null;
  superado: boolean;
}

export const DADOS_DO_CODIGO = [4, 6, 8, 10] as const;
export const POSICOES_MIN = 2, POSICOES_MAX = 5, TOLERANCIA_MAX = 6, AUXILIOS_MAX = 3;

export const CONTRAMEDIDAS: Record<Contramedida, { nome: string; texto: string }> = {
  emperrar: { nome: "Emperrar", texto: "O mecanismo emperra. É preciso consertar ou trocar." },
  bloquear: { nome: "Bloquear a interface", texto: "O acesso trava até ser liberado." },
  alarme: { nome: "Acionar alarme", texto: "O alarme dispara e avisa a segurança." },
  alterar: { nome: "Alterar o Código", texto: "O Código muda e a Tolerância volta ao máximo." },
  sinais: { nome: "Registrar sinais de violação", texto: "A porta fica com marcas de violação." },
  outra: { nome: "Contramedida", texto: "" },
};

export interface ModeloDeDesafio {
  nome: string; mecanica: boolean; dados: number[]; leitura: LeituraAcesso;
  tolerancia: number; contramedida: Contramedida; texto: string;
}

/** Os modelos do capítulo que são de porta. */
export const MODELOS_DE_PORTA: readonly ModeloDeDesafio[] = [
  { nome: "Tranca de mercadinho periférico", mecanica: true, dados: [4, 4], leitura: "direcional", tolerancia: 3, contramedida: "emperrar", texto: "A fechadura emperra. É preciso consertar ou achar outro caminho." },
  { nome: "Fechadura residencial", mecanica: true, dados: [4, 4], leitura: "direcional", tolerancia: 2, contramedida: "outra", texto: "O barulho chama a atenção de quem está por perto." },
  { nome: "Fechadura de oficina reforçada", mecanica: true, dados: [4, 4], leitura: "direcional", tolerancia: 1, contramedida: "emperrar", texto: "A fechadura emperra e fica com marcas de violação." },
  { nome: "Porta de depósito corporativo", mecanica: false, dados: [4, 6], leitura: "confirmacao", tolerancia: 2, contramedida: "alarme", texto: "O alarme dispara e avisa a segurança." },
];

export const DO_ZERO: ModeloDeDesafio = {
  nome: "", mecanica: true, dados: [4, 4], leitura: "direcional", tolerancia: 3,
  contramedida: "emperrar", texto: CONTRAMEDIDAS.emperrar.texto,
};

export const nomeDaLeitura = (l: LeituraAcesso) => (l === "confirmacao" ? "Confirmação" : "Direcional");
export const nomeDoCodigo = formatAccessCode;
export const rolarCodigo = rollAccessCode;
export const rolarPosicao = (faces: number) => rollAccessCode([faces])[0];
export const requisitos = (mecanica: boolean) => mecanica
  ? { kit: "Kit de Lockpicking", kitSlug: "kit_lock_picking", pericia: "Precisão", periciaSlug: "precisao" }
  : { kit: "Kit de Intrusão Digital", kitSlug: "kit_intrusao_digital", pericia: "Tecnomagia", periciaSlug: "tecnomagia" };
export const tentativasPorAcao = (nivel: number, auxilios: number) =>
  accessAttemptsPerAction(nivel, Math.max(0, Math.min(AUXILIOS_MAX, Math.trunc(auxilios) || 0)));

/** Desafio novo a partir de um modelo, com o Código rolado agora. */
export function desafioDoModelo(m: ModeloDeDesafio): DesafioGravado {
  return {
    modelo: m.nome, mecanica: m.mecanica, dados: [...m.dados], codigo: rolarCodigo(m.dados), leitura: m.leitura,
    toleranciaMax: m.tolerancia, tolerancia: m.tolerancia, contramedida: m.contramedida, contramedidaTexto: m.texto, visivel: false,
    leituras: [], acoes: {}, reveladas: [], riscos: [], marcadorId: null, superado: false,
  };
}

/** Tudo o que se grava, tirado do que o narrador vê — o Desfazer regrava isto. */
export function fotoDoDesafio(d: DesafioAcesso): DesafioGravado {
  const n = d.narrador;
  if (!n) throw new Error("Só o narrador guarda o desafio inteiro.");
  return {
    modelo: n.modelo, mecanica: d.mecanica, dados: d.dados, codigo: n.codigo, leitura: d.leitura,
    toleranciaMax: d.toleranciaMax, tolerancia: d.tolerancia, contramedida: n.contramedida, contramedidaTexto: d.contramedida ?? "", visivel: n.visivel,
    // O banco recalcula as leituras; guarda-se só o que foi apresentado.
    leituras: d.leituras.map(({ v, op, f }) => ({ v, op, ...(f ? { f } : {}) })) as LeituraFeita[],
    acoes: d.acoes, reveladas: d.reveladas.flatMap((v, i) => (v ? [i + 1] : [])), riscos: d.riscos, marcadorId: n.marcadorId, superado: d.superado,
  };
}

/** Compara uma combinação com o Código: para mostrar a mudança do narrador antes da resposta do servidor. */
export function lerCombinacao(codigo: readonly number[], v: readonly number[]): DirectionalFeedbackV12[] {
  return v.map((x, i) => (x === codigo[i] ? "correto" : x < codigo[i] ? "aumentar" : "diminuir"));
}

/** O desafio como fica depois de gravar `p`. */
export function aplicarNoDesafio(d: DesafioAcesso | null, id: string, p: Partial<DesafioGravado>): DesafioAcesso {
  const g: DesafioGravado = { ...(d ? fotoDoDesafio(d) : desafioDoModelo(DO_ZERO)), ...p };
  return {
    id, mecanica: g.mecanica, dados: g.dados, leitura: g.leitura, toleranciaMax: g.toleranciaMax, tolerancia: g.tolerancia,
    superado: g.superado, presa: g.tolerancia === 0 && countermeasureBlocksAccess(g.contramedida), contramedida: g.contramedidaTexto,
    reveladas: g.codigo.map((v, i) => (g.reveladas.includes(i + 1) ? v : 0)), riscos: g.riscos,
    leituras: g.leituras.map((l) => {
      const leitura = lerCombinacao(g.codigo, l.v);
      return { ...l, d: leitura, n: leitura.filter((x) => x === "correto").length };
    }),
    acoes: g.acoes, revision: d?.revision ?? 0,
    narrador: { modelo: g.modelo, codigo: g.codigo, contramedida: g.contramedida, visivel: g.visivel, marcadorId: g.marcadorId },
  };
}

// ── Da resposta do banco ─────────────────────────────────────────────

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : null);
const nums = (x: unknown): number[] => (Array.isArray(x) ? x.map(Number).filter(Number.isFinite) : []);
const SINAIS = new Set(["aumentar", "diminuir", "correto"]);

export function desafioDeJson(x: unknown): DesafioAcesso | null {
  const o = obj(x);
  const dados = nums(o?.dados);
  if (!o || typeof o.id !== "string" || dados.length < POSICOES_MIN || (o.leitura !== "direcional" && o.leitura !== "confirmacao")) return null;
  const n = obj(o.narrador);
  const acoes: DesafioAcesso["acoes"] = {};
  for (const [id, a] of Object.entries(obj(o.acoes) ?? {})) {
    const v = obj(a);
    if (v) acoes[id] = { feitas: Number(v.feitas) || 0, max: Number(v.max) || 1 };
  }
  return {
    id: o.id, mecanica: o.mecanica === true, dados, leitura: o.leitura,
    toleranciaMax: Number(o.toleranciaMax) || 1, tolerancia: Number(o.tolerancia) || 0,
    superado: o.superado === true, presa: o.presa === true,
    contramedida: typeof o.contramedida === "string" ? o.contramedida : null,
    reveladas: dados.map((_, i) => nums(o.reveladas)[i] ?? 0),
    riscos: Array.isArray(o.riscos) ? o.riscos.filter((r): r is string => typeof r === "string") : [],
    leituras: (Array.isArray(o.leituras) ? o.leituras : []).flatMap((l): LeituraFeita[] => {
      const v = obj(l), op = obj(v?.op), f = obj(v?.f);
      if (!v) return [];
      const d = Array.isArray(v.d) ? v.d.filter((z): z is DirectionalFeedbackV12 => SINAIS.has(z as string)) : null;
      return [{
        v: nums(v.v), n: Number(v.n) || 0,
        op: { id: String(op?.id ?? ""), nome: String(op?.nome ?? ""), sigla: String(op?.sigla ?? "") },
        ...(d?.length === dados.length ? { d } : {}),
        ...(f ? { f: { antes: Number(f.antes) || 0, depois: Number(f.depois) || 0 } } : {}),
      }];
    }),
    acoes, revision: Number(o.revision) || 0,
    narrador: n ? {
      modelo: String(n.modelo ?? ""), codigo: nums(n.codigo),
      contramedida: (n.contramedida as Contramedida) in CONTRAMEDIDAS ? n.contramedida as Contramedida : "outra",
      visivel: n.visivel === true, marcadorId: typeof n.marcadorId === "string" ? n.marcadorId : null,
    } : null,
  };
}

/**
 * O que as informações públicas já descartam, como "0-4": os riscos do
 * narrador, as posições reveladas e, na Direcional, o que cada leitura
 * deixou de fora.
 */
export function valoresDescartados(d: DesafioAcesso): Set<string> {
  const fora = new Set(d.riscos);
  d.dados.forEach((faces, i) => {
    for (let n = 1; n <= faces; n++) {
      if (d.reveladas[i] && n !== d.reveladas[i]) fora.add(`${i}-${n}`);
      if (d.leitura !== "direcional") continue;
      for (const l of d.leituras) {
        const s = l.d?.[i], x = l.v[i];
        if ((s === "aumentar" && n <= x) || (s === "diminuir" && n >= x) || (s === "correto" && n !== x)) fora.add(`${i}-${n}`);
      }
    }
  });
  return fora;
}

/** Posições cujo valor já se sabe: reveladas ou, na Direcional, acertadas. 0 onde não se sabe. */
export function valoresSabidos(d: DesafioAcesso): number[] {
  return d.dados.map((_, i) => d.reveladas[i]
    || (d.leitura === "direcional" ? d.leituras.find((l) => l.d?.[i] === "correto")?.v[i] ?? 0 : 0));
}

// ── Desenho do Caminho ───────────────────────────────────────────────

export interface GeometriaCaminho {
  largura: number; altura: number; larguraJanela: number;
  /** Coluna dos números muito alta: a janela economiza espaço embaixo. */
  alto: boolean;
  colunas: string;
  fundoDoHex: string[];
  celula: (posicao: number, valor: number) => { x: number; y: number; w: number; h: number; t: number };
  linha: (v: readonly number[]) => string;
  partes: (v: readonly number[]) => string[];
}

/** Até d6, uma coluna de valores; dado maior vira colmeia, com dois valores por linha. */
export function geometriaDoCaminho(faces: readonly number[], ajustando = false): GeometriaCaminho {
  const colmeia = faces.map((f) => f > 6);
  const passo = faces.some((f) => f === 6) ? (ajustando ? 36 : 40) : 52;
  const hex = passo === 52 ? 46 : passo === 40 ? 36 : 33;
  const base = colmeia.some(Boolean) ? 88 : faces.length > 3 ? 76 : 264 / faces.length;
  let larguras = colmeia.map((k) => (k ? 116 : base));
  const falta = 264 - larguras.reduce((a, b) => a + b, 0);
  if (falta > 0) larguras = larguras.map((l) => l + falta / faces.length);
  const inicios = larguras.map((_, i) => 62 + larguras.slice(0, i).reduce((a, b) => a + b, 0));
  const largura = 134 + larguras.reduce((a, b) => a + b, 0);
  const linhas = faces.map((f) => Math.ceil(f / 2));
  const alturas = faces.map((f, i) => (colmeia[i] ? linhas[i] * 34 + 8 : f * passo));
  const altura = Math.max(...alturas);
  const centro = (i: number, v: number): [number, number] => {
    const topo = (altura - alturas[i]) / 2;
    if (!colmeia[i]) return [larguras[i] / 2, topo + (faces[i] - v + 0.5) * passo];
    const r = linhas[i] - 1 - Math.floor((v - 1) / 2);
    return [larguras[i] / 2 + ((v - 1) % 2 ? 18.5 : -18.5) + (r % 2 ? 9.25 : -9.25), topo + r * 34 + 21];
  };
  const pontos = (v: readonly number[]): [number, number][] => [
    [20, altura / 2],
    ...faces.map((_, i): [number, number] => (v[i] ? [inicios[i] + centro(i, v[i])[0], centro(i, v[i])[1]] : [inicios[i] + larguras[i] / 2, altura / 2])),
    [largura - 20, altura / 2],
  ];
  const curva = (a: [number, number], b: [number, number]) => { const c = (a[0] + b[0]) / 2; return `C${c} ${a[1]} ${c} ${b[1]} ${b[0]} ${b[1]}`; };
  return {
    largura, altura, larguraJanela: largura + 42, alto: altura > 220,
    colunas: `62px ${larguras.map((l) => `${l}px`).join(" ")} minmax(0, 1fr)`,
    fundoDoHex: colmeia.map((k) => (k ? "rgba(8,26,38,.62)" : "#081a26")),
    celula: (i, v) => {
      const [x, y] = centro(i, v), w = colmeia[i] ? 37 : 64, h = colmeia[i] ? 34 : passo;
      return { x: x - w / 2, y: y - h / 2, w, h, t: colmeia[i] ? 42 : hex };
    },
    linha: (v) => { const p = pontos(v); return `M${p[0].join(" ")}` + p.slice(1).map((b, i) => curva(p[i], b)).join(""); },
    partes: (v) => { const p = pontos(v); return p.slice(1).map((b, i) => `M${p[i].join(" ")}${curva(p[i], b)}`); },
  };
}

/** Arcos de Tolerância em volta da porta, do segmento `de` ao `ate`, centrados em (0, 0). */
export function arcosDeTolerancia(total: number, de: number, ate: number, raio: number): string {
  const p = (graus: number) => { const t = graus * Math.PI / 180; return `${(raio * Math.cos(t)).toFixed(2)} ${(raio * Math.sin(t)).toFixed(2)}`; };
  const passo = 360 / total, folga = total > 4 ? 6 : 8;
  let d = "";
  for (let i = de; i < ate; i++) d += `M${p(-90 + i * passo + folga)}A${raio} ${raio} 0 0 1 ${p(-90 + (i + 1) * passo - folga)}`;
  return d;
}
