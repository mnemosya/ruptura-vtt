import { fixtureConversaoV15 } from "./compendio-conversao-v15";
import { fixtureCatalogos } from "./catalogos-v15";
import { COMPENDIO_V15 } from "../../src/lib/compendio/configuracao";
import { prepararCompendioV15 } from "../../src/lib/compendio/preparar";
import type { BlocoNotion } from "../../src/lib/compendio/converter";

// Conteúdo de demonstração, sem vínculo com uma ficha ou mesa.
export function pilotosDoLivro() {
  const { captura, capitulos, combate, condicoes, tecnico, cacador, sinaptica } = fixtureConversaoV15();
  let numero = 0;
  const trecho = (plain_text: string, bold = false, code = false) => ({ type: "text", plain_text, annotations: { bold, code } });
  const bloco = (type: string, dados: object, filhos?: BlocoNotion[]): BlocoNotion => ({
    id: "ea".repeat(14) + (++numero).toString(16).padStart(4,"0"), type, [type]: dados, filhos,
  });
  const par = (texto: string) => bloco("paragraph", { rich_text: [trecho(texto)] });
  const tabela = (linhas: string[][]) => bloco("table", { has_column_header: true, table_width: linhas[0].length },
    linhas.map(l => bloco("table_row", { cells: l.map(t => [trecho(t, t.includes("+"), t.includes("+"))]) })));
  const nota = (titulo: string, texto: string) => bloco("callout", { rich_text: [trecho(titulo,true), trecho(texto)] });
  const paginas = captura.paginas;
  const biotica = COMPENDIO_V15.galerias[1].paginas[0];
  const mundo = capitulos[30], arsenal = capitulos[22];
  paginas[combate].blocos[0].filhos!.unshift(bloco("paragraph", { rich_text: [
    trecho("Exemplo de leitura. ",true), trecho("Queimando 2",true,true), trecho(" · "), trecho("2 PA",true,true),
    trecho(" · "), trecho("5 Mana",true,true),
  ] }));
  paginas[combate].blocos.push(nota("Esta frase", " começa em negrito e continua em minúsculas."));
  paginas[combate].blocos.push(bloco("quote", {rich_text:[trecho("Exemplo: 2 PA em uma ação ilustrativa.")]}));
  paginas[condicoes].blocos[0].heading_2 = { rich_text: [trecho("CONDIÇÕES")], is_toggleable: true };
  paginas[condicoes].blocos[0].filhos![0].filhos!.push(tabela([["Nível","Efeito"],["1","Primeiro exemplo"],["2","Segundo exemplo"]]));
  const fonte = fixtureCatalogos();
  const lista = fonte.paginas[sinaptica].blocos[0];
  lista.filhos = lista.filhos!.slice(0,1);
  const mergulho = lista.filhos[0].filhos![1];
  mergulho.filhos!.push(tabela([["Tempo","Custo"],["1 minuto","Mana variável"]]));
  paginas[sinaptica].blocos = [lista];
  paginas[biotica].blocos = [
    nota("CANALIZAÇÃO", ""), nota("MANIFESTAÇÃO:", " exemplo de apresentação."),
    bloco("heading_2", { rich_text: [trecho("LISTA DE MAGIAS")], is_toggleable: true }, [
      bloco("heading_3", { rich_text: [trecho("MAGIAS DE NÍVEL 1")], is_toggleable: true }, [
        bloco("toggle", { rich_text: [trecho("FICHA DE EXEMPLO "), trecho("2–4 Mana", true,true), trecho(" "), trecho("1 minuto",true,true)] },
          ["Nível: 1", "Tipo: Exemplo", "Alcance: 2 m", "Duração: 1 turno", "Pré-requisito: —"].map(par)),
      ]),
    ]),
  ];
  paginas[biotica].blocos[0].filhos = [par("Requisitos de demonstração da Vertente.")];
  paginas[tecnico].blocos.unshift(tabela([["Rank","Progressão"],["E","Projeto de exemplo"],["C","Aprimoramento"]]));
  paginas[tecnico].blocos.push(par("[Gatilho] e [Resposta]"), tabela([["Projeto","Fórmula"],["A","Corpo + 2"],["B","Mente + 2"],["C","Corpo + 1d8"]]));
  paginas[cacador].blocos.push(bloco("numbered_list_item", {rich_text:[trecho("Companheiros")]}, [
    bloco("bulleted_list_item", {rich_text:[trecho("Opção de demonstração")]}),
  ]));
  paginas[mundo].blocos.unshift(par("Primeiro parágrafo de abertura da página."), par("Segundo parágrafo de introdução."),
    bloco("quote",{rich_text:[trecho("Trecho narrativo de demonstração.")]}),
    bloco("image",{type:"external",external:{url:"/forja/regioes/talesh.webp"},caption:[trecho("Talesh · Acervo da Forja")]}));
  paginas[arsenal].blocos = [tabela([Array.from({length:11},(_,i) => "Coluna " + (i+1)),
    Array.from({length:11},(_,i) => String(i+1) + " m")])];
  const { documentos } = prepararCompendioV15(captura, "1".repeat(40));
  return Object.entries({Combate:combate, Condições:condicoes, Biótica:biotica, Sináptica:sinaptica, Técnico:tecnico,
    Caçador:cacador, "Mundo Conhecido":mundo, Arsenal:arsenal}).map(([titulo,id]) => ({
      ...documentos.find(d => d.notionPageId === id)!, titulo, pageId:id,
    }));
}
