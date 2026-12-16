import { COMPENDIO_V15, versaoProcessamento } from "../../src/lib/compendio/configuracao";
import type { BlocoNotion } from "../../src/lib/compendio/converter";
import type { CapturaCompendioV15 } from "../../src/lib/compendio/preparar";

export const DATA_FIXTURE = "2026-12-12T00:00:00Z";
export const SUBPAGINA_FIXTURE = "ffffffffffffffffffffffffffff0001";
export const NETA_FIXTURE = "ffffffffffffffffffffffffffff0002";
const rich = (plain_text: string) => [{ type: "text", plain_text }];

export function fixtureCompendioV15(): CapturaCompendioV15 {
  let n = 0;
  const bloco = (type: string, dados: object, filhos?: BlocoNotion[]): BlocoNotion => ({
    id: (++n).toString(16).padStart(32, "0"),
    type,
    [type]: dados,
    ...(filhos ? { has_children: true, filhos } : {}),
  });
  const pagina = (id: string, titulo: string) => ({ id, titulo, editadoEm: DATA_FIXTURE, blocos: [
    bloco("paragraph", { rich_text: rich("Parágrafo sintético para testar a coleta.") }),
  ] });
  const filho = (id: string, title: string): BlocoNotion => ({ id, type: "child_page", child_page: { title }, has_children: true });

  const indice: BlocoNotion[] = [];
  const paginas: CapturaCompendioV15["paginas"] = {};
  let parte = 0;
  for (const [i, id] of COMPENDIO_V15.capitulos.entries()) {
    if (i === 0 || i === COMPENDIO_V15.fimDasPartes[parte - 1]) {
      indice.push(bloco("heading_1", { rich_text: rich(`Parte ${++parte}`) }));
    }
    const titulo = `${i + 1}. Capítulo de teste ${i + 1}`;
    indice.push(filho(id, titulo));
    paginas[id] = pagina(id, titulo);
  }

  for (const [i, galeria] of COMPENDIO_V15.galerias.entries()) {
    const linhas = [...galeria.paginas].reverse().map((id, j) => {
      const titulo = `Registro ${j + 1}`;
      paginas[id] = pagina(id, titulo);
      return { id, titulo, textos: {}, selecoes: {}, icone: null, editadoEm: DATA_FIXTURE };
    });
    const galeriaAninhada: BlocoNotion = {
      id: galeria.bloco,
      type: "child_database",
      child_database: { title: "Galeria de teste" },
      fonteLinhas: galeria.fonte,
      linhas,
    };
    const filhos = i === 0 ? [galeriaAninhada, filho(SUBPAGINA_FIXTURE, "Página complementar")] : [galeriaAninhada];
    paginas[galeria.capitulo].blocos.push(bloco("heading_2", { rich_text: rich("Seção"), is_toggleable: true }, [
      bloco("callout", { rich_text: rich("Nota") }, [
        bloco("bulleted_list_item", { rich_text: rich("Lista") }, filhos),
      ]),
    ]));
  }

  paginas[SUBPAGINA_FIXTURE] = pagina(SUBPAGINA_FIXTURE, "Página complementar");
  paginas[SUBPAGINA_FIXTURE].blocos.push(filho(NETA_FIXTURE, "Página aninhada"));
  paginas[NETA_FIXTURE] = pagina(NETA_FIXTURE, "Página aninhada");

  return {
    raiz: COMPENDIO_V15.raiz,
    processamento: versaoProcessamento(COMPENDIO_V15),
    capturadaEm: DATA_FIXTURE,
    indice,
    paginas,
  };
}
