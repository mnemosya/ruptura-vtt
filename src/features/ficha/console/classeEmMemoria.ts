/**
 * Classe de cada personagem já vista nesta aba do navegador. Deixa a
 * janela de carregamento da ficha mostrar o emblema certo antes de a
 * ficha chegar. `undefined` = ainda não se sabe; `null` = sem classe.
 */
const classes = new Map<string, string | null>();

export function lembrarClasse(characterId: string, classe: string | null): void {
  classes.set(characterId, classe);
}

export function classeLembrada(characterId: string): string | null | undefined {
  return classes.get(characterId);
}
