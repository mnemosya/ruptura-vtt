import { COMPENDIO_V15 } from "../../src/lib/compendio/configuracao";
import type { BlocoNotion } from "../../src/lib/compendio/converter";
import { fixtureCompendioV15 } from "./compendio-v15";

export function fixtureConversaoV15() {
  const captura = fixtureCompendioV15();
  const { capitulos, galerias: [classes, vertentes] } = COMPENDIO_V15;
  const [vanguarda, combatente, cacador, , tecnico, ancora] = classes.paginas;
  const sinaptica = vertentes.paginas[5];
  let n = 0;
  const bloco = (type: string, dados: object, filhos?: BlocoNotion[]): BlocoNotion => ({
    id: "d".repeat(28) + (++n).toString(16).padStart(4, "0"),
    type, [type]: dados,
    ...(filhos?.length ? { has_children: true, filhos } : {}),
  });
  const rich = (plain_text: string, bold = false) => [{ type: "text", plain_text, annotations: { bold } }];
  const texto = (t: string, bold = false) => bloco("paragraph", { rich_text: rich(t, bold) });
  const toggle = (t: string, ...filhos: BlocoNotion[]) => bloco("toggle", { rich_text: rich(t) }, filhos);
  const h = (nivel: number, t: string, ...filhos: BlocoNotion[]) => bloco(`heading_${nivel}`, {
    rich_text: rich(t), is_toggleable: filhos.length > 0,
  }, filhos);
  const regra = (nome: string, efeito = "Texto sintético do efeito.") => toggle(nome, texto("Efeito: " + efeito));
  const classe = (...filhos: BlocoNotion[]) => [h(2, "CARACTERÍSTICAS DE CLASSE", ...filhos)];

  const esquivar = regra("ESQUIVAR REAÇÃO");
  const escapar = regra("ESCAPAR 2 PA");
  const danoMassivo = h(3, "DANO MASSIVO");
  esquivar.toggle = { rich_text: [{ type: "text", plain_text: "ESQUIVAR REAÇÃO", href: `https://app.notion.com/p/${capitulos[20]}#${danoMassivo.id}` }] };
  const textoDano = "Parágrafo sintético que deve pertencer ao heading aberto.";
  const combate = capitulos[20];
  captura.paginas[combate].blocos = [h(2, "COMBATE", toggle("AÇÕES", esquivar, escapar, regra("CLARÃO 1 PA")), danoMassivo, texto(textoDano), h(3, "INTERVALO"), texto("Texto de outra regra."))];

  const condicoes = capitulos[14];
  const queimando = regra("QUEIMANDO");
  const caido = regra("CAÍDO");
  captura.paginas[condicoes].blocos = classe(queimando, caido, regra("AGARRADO"), regra("LENTO"));

  const protocolo = h(4, "PROTOCOLO REATIVO");
  const nucleo = texto("NÚCLEO DE IA", true);
  const artifice = toggle("MODIFICAÇÕES DO ARTÍFICE", regra("CALIBRAR 1 RAM"));
  const operacaoTec = texto("OPERAÇÃO SINCRONIZADA", true);
  const operacaoAnc = texto("OPERAÇÃO SINCRONIZADA", true);
  const funcoes = h(4, "FUNÇÕES");
  const rankArtifice = h(4, "RANK C", nucleo, texto("Efeito sintético do núcleo."), funcoes, artifice);
  captura.paginas[tecnico].blocos = classe(
    h(3, "RANK E", protocolo, texto("Gatilho sintético.")),
    h(3, "ARTÍFICE", rankArtifice),
    h(3, "OUTRA SUBCLASSE", h(4, "RANK C", operacaoTec, texto("Efeito técnico."))),
  );
  captura.paginas[ancora].blocos = classe(h(3, "COORDENADOR", h(4, "RANK C", operacaoAnc, texto("Efeito de coordenação."))));

  const serpentes = h(4, "SERPENTES");
  const constritoras = regra("CONSTRITORAS");
  captura.paginas[cacador].blocos = classe(h(3, "DOMADOR", h(4, "RANK E", serpentes, constritoras, regra("PEÇONHENTAS"))));

  const mergulho = regra("MERGULHO MANA VARIÁVEL 2 PA");
  const rajada = regra("RAJADA ELEMENTAL 4 MANA + 2 PA");
  const trama = h(4, "MAGIAS DE TRAMA");
  captura.paginas[sinaptica].blocos = [h(2, "LISTA DE MAGIAS", h(3, "MAGIAS DE NÍVEL 2", trama, mergulho, rajada))];

  captura.paginas[capitulos[11]].blocos = [regra("PRECISÃO"), regra("MARCA 2"), regra("MARCA")];
  captura.paginas[capitulos[22]].blocos = [regra("PRECISÃO"), regra("CLARÃO"), regra("COMPARTIMENTO OCULTO")];
  captura.paginas[capitulos[23]].blocos = [regra("COMPARTIMENTO OCULTO"), toggle("EXEMPLO DE USO", regra("TERMO DO EXEMPLO 1 PA"))];
  captura.paginas[combatente].blocos = classe(h(3, "RANK E", h(4, "CONTRA-ATAQUE"), texto("Efeito de Combatente.")));
  captura.paginas[vanguarda].blocos = classe(h(3, "BERSERKER", h(4, "RANK E", texto("CONTRA-ATAQUE", true), texto("Efeito de Berserker."))));
  captura.paginas[capitulos[30]].blocos = [h(2, "O MUNDO CONHECIDO", h(3, "RUPTURA"), toggle("ARQUIVOS ANTIGOS 2 PA", texto("Prosa narrativa.")))];

  const antiga = "f".repeat(28) + "ab01";
  const pendente = "f".repeat(28) + "ab02";
  const link = (pageId: string, fragmento: string, rotulo: string) => bloco("paragraph", {
    rich_text: [{ type: "text", plain_text: rotulo, href: `https://app.notion.com/p/${pageId}#${fragmento}` }],
  });
  captura.paginas[combate].blocos.push(link(cacador, serpentes.id, "Rótulo original"));
  captura.paginas[combate].blocos.push(link(antiga, "serpentes", "Link histórico da fixture"));
  captura.paginas[combate].blocos.push(link(antiga, pendente, "Link sem equivalência comprovada"));
  captura.correspondencias = [{
    anterior: { pageId: antiga, ancora: "serpentes" },
    atual: { pageId: cacador, ancora: serpentes.id },
    evidencia: "Snapshot histórico sintético emparelhado com o bloco desta fixture.",
  }];

  return {
    captura, capitulos, combate, condicoes, tecnico, cacador, sinaptica, ancora, antiga, pendente,
    esquivar, escapar, danoMassivo, textoDano, queimando, caido, protocolo, nucleo, artifice, funcoes,
    rankArtifice, serpentes, constritoras, mergulho, rajada, trama, operacaoTec, operacaoAnc,
  };
}
