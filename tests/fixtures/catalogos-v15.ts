import { COMPENDIO_V15 } from "../../src/lib/compendio/configuracao";
import type { BlocoNotion } from "../../src/lib/compendio/converter";
import { fixtureCompendioV15 } from "./compendio-v15";

// Dados de ensaio. Nenhuma descrição, identidade de ficha ou escolha daqui é canônica.
export function fixtureCatalogos(preencherMatriz = false) {
  const captura = fixtureCompendioV15();
  const nomes = ["Biótica", "Cinética", "Cognitiva", "Energética", "Material", "Sináptica"];
  const quantidades = [[7,12,8,7,7],[8,8,9,2,3],[8,9,10,7,4],[8,12,8,6,2],[9,9,9,6,5],[10,10,15,6,5]];
  const exemplos: Record<string, string> = {
    "1/5": "Singularidade 3–6 MANA 1 HORA", "3/2": "Rajada Elemental 4 MANA 2 PA",
    "5/1": "Mergulho MANA VARIÁVEL 2 PA", "5/3": "Redline 3 MANA REAÇÃO",
    "5/5": "Construto 3 MANA TEMPO VARIÁVEL", "4/2": "Ficha sintética 3 MANA 2 PA",
  };
  let contador = 0;
  const rich = (plain_text: string) => [{ type: "text", plain_text }];
  const bloco = (type: string, dados: object, filhos?: BlocoNotion[]): BlocoNotion => ({
    id: "ac".repeat(14) + (++contador).toString(16).padStart(4,"0"), type, [type]: dados,
    ...(filhos?.length ? { filhos, has_children: true } : {}),
  });
  const texto = (t: string) => bloco("paragraph", { rich_text: rich(t) });
  const heading = (nivel: number, nome: string, filhos?: BlocoNotion[]) => bloco("heading_" + nivel, { rich_text: rich(nome), is_toggleable: !!filhos }, filhos);
  for (const [i, id] of COMPENDIO_V15.galerias[1].paginas.entries()) {
    captura.paginas[id].titulo = nomes[i];
    const niveis = quantidades[i].map((total, j) => {
      const titulo = exemplos[i + "/" + (j+1)];
      const filhos: BlocoNotion[] = [];
      if (i === 5) filhos.push(heading(4, "MAGIAS DE TRAMA"));
      for (let k = 0; k < (preencherMatriz ? total : Number(!!titulo)); k++) {
        const t = (k === 0 && titulo) || `Teste ${i}-${j}-${k} 2 MANA 1 PA`;
        const corpo = ["Nível: " + (j+1), "Tipo: Tipo sintético", "Alcance: 2 m", "Duração: 1 turno", "Pré-requisito: —"].map(texto);
        if (t.startsWith("Mergulho")) corpo.push(texto("Aquisição: Automática (exemplo sintético)"));
        corpo.push(texto("Descrição sintética."));
        if (t.startsWith("Ficha sintética") || t.startsWith("Construto")) corpo.push(
          bloco("toggle", { rich_text: rich("Sustentação") }, [bloco("bulleted_list_item", { rich_text: rich("Opção de ensaio.") })]),
          bloco("table", { table_width: 2 }, [bloco("table_row", { cells: [rich("A"), rich("B")] })]),
        );
        filhos.push(bloco("toggle", { rich_text: rich(t) }, corpo));
      }
      return heading(3, "MAGIAS DE NÍVEL " + (j+1), filhos);
    });
    captura.paginas[id].blocos = [heading(2, "LISTA DE MAGIAS", niveis)];
  }
  return captura;
}
