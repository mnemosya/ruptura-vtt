/**
 * O que o sucesso crítico faz além do dano: as oito propriedades de arma do
 * Arsenal, e o Lento do Criojetor. Puro — quem lê a ficha é `criticoNaFicha`, quem grava é o servidor.
 */

export const PROPRIEDADES_DE_CRITICO = ["precisao", "contusao", "sangramento", "queimadura", "ofuscamento", "empurrao", "atordoamento", "desarme", "congelamento"] as const;
export type PropriedadeDeCritico = (typeof PROPRIEDADES_DE_CRITICO)[number];
export const CONDICAO_DA_PROPRIEDADE: Partial<Record<PropriedadeDeCritico, string>> = { contusao: "contundido", sangramento: "sangrando", queimadura: "queimando", ofuscamento: "ofuscado", congelamento: "lento" };
/** Acabam no fim do próximo turno de quem sofreu. */
export const COM_PRAZO: readonly string[] = ["ofuscado", "cego", "atordoado", "lento"];
export const METROS_DO_EMPURRAO = 2;
export const CD_DO_CRITICO = 10;

type P = Record<string, unknown>;
const objeto = (v: unknown): P | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? v as P : null);
const numero = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** O golpe entrou com Margem 7 ou mais, sem bloqueio nem cobertura no caminho. */
export const ehCritico = (p: P): boolean => p.acertou === true && p.bloqueou !== true && !p.naCobertura && (numero(p.margem) ?? 0) >= 7;

/** As propriedades que este golpe ativou. A Rajada Elemental ígnea queima no crítico, como a Queimadura. */
export function propriedadesDoCritico(p: P): PropriedadeDeCritico[] {
  if (!ehCritico(p)) return [];
  const daArma = objeto(p.armaUsada)?.propriedades, tem = new Set<unknown>(Array.isArray(daArma) ? daArma : []);
  if (objeto(p.rajadaElemental)?.escolha === 0) tem.add("queimadura");
  return PROPRIEDADES_DE_CRITICO.filter((x) => tem.has(x));
}
export const condicoesDe = (l: readonly PropriedadeDeCritico[]): string[] => l.flatMap((x) => CONDICAO_DA_PROPRIEDADE[x] ?? []);

/** `antes` e `depois` são níveis; 0 é sem a condição. Iguais: ela já estava no máximo. */
export interface CondicaoDoCritico { slug: string; antes: number; depois: number }
export interface Critico {
  propriedades: PropriedadeDeCritico[];
  condicoes: CondicaoDoCritico[];
  /** Os testes de Vigor abertos por ele. */
  testes: { id: string; faz: "atordoamento" | "desarme" }[];
}
/** O caminho de quem foi empurrado. `metros` 0: a parede estava logo atrás. */
export interface EmpurraoDoCritico { de: { q: number; r: number }; para: { q: number; r: number }; metros: number }

export function criticoDeJson(v: unknown): Critico | null {
  const p = objeto(v);
  if (!p) return null;
  const lista = (x: unknown) => (Array.isArray(x) ? x : []);
  return {
    propriedades: PROPRIEDADES_DE_CRITICO.filter((x) => lista(p.propriedades).includes(x)),
    condicoes: lista(p.condicoes).flatMap((x) => { const c = objeto(x), antes = numero(c?.antes), depois = numero(c?.depois); return c && typeof c.slug === "string" && antes !== null && depois !== null ? [{ slug: c.slug, antes, depois }] : []; }),
    testes: lista(p.testes).flatMap((x) => { const t = objeto(x); return t && typeof t.id === "string" && (t.faz === "atordoamento" || t.faz === "desarme") ? [{ id: t.id, faz: t.faz }] : []; }),
  };
}
const ponto = (v: unknown) => { const p = objeto(v), q = numero(p?.q), r = numero(p?.r); return q !== null && r !== null ? { q, r } : null; };
/** O que veio da tela do narrador, conferido: ninguém é empurrado mais do que a regra manda. */
export function empurraoDeJson(v: unknown): EmpurraoDoCritico | null {
  const p = objeto(v), de = ponto(p?.de), para = ponto(p?.para), metros = numero(p?.metros);
  return p && de && para && metros !== null && metros >= 0 && metros <= METROS_DO_EMPURRAO + 0.01 ? { de, para, metros } : null;
}

/** O item sai pelo lado, a 2,25 raios do corpo, quica e para um pouco adiante. Em metros, na conta da prancheta. */
export function ondeCai(atacante: { x: number; y: number }, alvo: { x: number; y: number }, raio: number): { x: number; y: number } {
  const dx = alvo.x - atacante.x, dy = alvo.y - atacante.y, d = Math.hypot(dx, dy) || 1, u = d === 1 && !dx && !dy ? { x: 1, y: 0 } : { x: dx / d, y: dy / d }, n = { x: -u.y, y: u.x };
  return { x: alvo.x + (n.x * 2.65 + u.x * 0.7) * raio, y: alvo.y + (n.y * 2.65 + u.y * 0.7) * raio };
}
