/** Nomes de token: "Guarda", "Guarda 2"… e o próximo que ainda não existe. */

const FINAL = /\s+(\d{1,4})$/;
/** "Guarda 2" → "Guarda". Um nome que é só número fica como está. */
export const baseDoNome = (nome: string): string => nome.trim().replace(FINAL, "") || nome.trim();
/** Sem número no fim, conta como o primeiro. */
export const numeroDoNome = (nome: string): number => Number(nome.trim().match(FINAL)?.[1] ?? 1);

const mesma = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "accent" }) === 0;

export function proximoNumero(base: string, nomes: readonly string[]): number {
  const usados = nomes.filter((n) => mesma(baseDoNome(n), base)).map(numeroDoNome);
  return usados.length ? Math.max(...usados) + 1 : 1;
}
/** O primeiro de todos fica sem número. */
export function proximoNome(base: string, nomes: readonly string[]): string {
  const n = proximoNumero(base, nomes);
  return n === 1 ? base : `${base} ${n}`;
}

/** O próprio nome, se ninguém o usa; senão, o próximo número. */
export const nomeLivre = (nome: string, nomes: readonly string[]): string => (nomes.some((n) => mesma(n.trim(), nome.trim())) ? proximoNome(baseDoNome(nome), nomes) : nome.trim());

/** Em ordem, com "Guarda 10" depois de "Guarda 9". */
export const porNome = <T extends { nome: string }>(tokens: readonly T[]): T[] => [...tokens].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
