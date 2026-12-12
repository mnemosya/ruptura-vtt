import type { BlocoCompendio } from "./tipos";

export function blocosParaCodex(blocos: BlocoCompendio[]): BlocoCompendio[] {
  return blocos.flatMap((bloco): BlocoCompendio[] => {
    switch (bloco.tipo) {
      case "titulo":
      case "paragrafo": {
        const { corpo, ...cabecalho } = bloco;
        return [cabecalho, ...blocosParaCodex(corpo ?? [])];
      }
      case "verbete":
      case "citacao":
      case "destaque":
        return [{ ...bloco, filhos: blocosParaCodex(bloco.filhos) }];
      case "lista":
        return [{ ...bloco, itens: bloco.itens.map(item => ({ ...item, filhos: blocosParaCodex(item.filhos) })) }];
      default:
        return [bloco];
    }
  });
}
