/**
 * Quem é magista rola o Dado Normal e o de Sobrecarga em todo teste: quando
 * se pergunta, a quem, e o que acontece com o que já foi pago.
 * Uso: npx tsx tests/unit/test-vtt-combate-dois-dados.ts
 */
import { type ComEscolha, type Escolha, type ParDoTeste, aEscolher, comEscolhas, maoDoTeste, paresDe, pedirEscolha, recibosDe } from "../../src/features/vtt/combate/dadoDeSobrecarga";
import { desfechoDoTeste } from "../../src/features/vtt/combate/conjuracao";
import { MAGIAS } from "../../src/features/vtt/combate/magias";
import { recadoDeJson } from "../../src/features/vtt/combate/recadoDoDado";
import { formulasDaConjuracao, rolagemDoAcerto } from "../../src/lib/character/spells";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const quem = { tokenId: "t1", nome: "Kael" }, cd8 = (t: number) => t >= 8;
const pergunta = (par: ParDoTeste, muda?: (t: number) => unknown) => { const e = aEscolher(par, { quem, soma: 2, muda }); return e && [e.de, e.para]; };

async function rodar() {
  igual("a mão tem um dado, ou dois para quem é magista", [maoDoTeste("#fff", false).length, maoDoTeste("#fff", true).length], [1, 2]);
  igual("cada um leva os próprios dados", paresDe([true, false, true], [3, 9, 5, 2, 7]), [{ dado: 3, outro: 9 }, { dado: 5 }, { dado: 2, outro: 7 }]);
  igual("a troca que salva o teste pergunta", pergunta({ dado: 3, outro: 7 }, cd8), [5, 9]);
  igual("quem já passou não é perguntado", pergunta({ dado: 6, outro: 9 }, cd8), null);
  igual("a troca que continua falhando não pergunta", pergunta({ dado: 2, outro: 4 }, cd8), null);
  igual("dado menor ou igual não pergunta", [pergunta({ dado: 6, outro: 6 }), pergunta({ dado: 6, outro: 2 })], [null, null]);
  igual("sem alvo conhecido, qualquer total maior pergunta", pergunta({ dado: 6, outro: 7 }), [8, 9]);
  igual("sem o segundo dado não há o que escolher", [pergunta({ dado: 1 }), pergunta({ dado: 1, outro: null }), pergunta({ dado: 1, outro: 11 })], [null, null, null]);

  const soltas = Object.entries(MAGIAS), critica = soltas.find(([, m]) => m.condicao?.critica || m.grave)![0], comum = soltas.find(([, m]) => !m.condicao?.critica && !m.grave)![0];
  igual("falhar por 7 só é outro resultado onde a magia diz", [critica, comum].map((m) => [desfechoDoTeste(m, 12, 5), desfechoDoTeste(m, 12, 6), desfechoDoTeste(m, 12, 12)]), [["grave", "falhou", "passou"], ["falhou", "falhou", "passou"]]);

  // Dois magistas na mesma ação: cada um responde uma vez, e quem reagiu primeiro.
  const agir = async (pares: ParDoTeste[]): Promise<ComEscolha> => {
    const e = aEscolher(pares[0], { quem, soma: 0, muda: cd8 }) ?? aEscolher(pares[1], { vez: 1, quem: { tokenId: "t2", nome: "Ive" }, soma: 0, muda: cd8 });
    return e ? pedirEscolha(e) : { ok: true };
  };
  const ordem: string[] = [], pares: ParDoTeste[] = [{ dado: 2, outro: 9 }, { dado: 3, outro: 10 }];
  const r = await comEscolhas(pares, agir, async (e: Escolha) => { ordem.push(e.nome); return e.vez === 0 ? "recibo" : null; });
  igual("os dois decidem, na ordem", [r.ok, ordem], [true, ["Kael", "Ive"]]);
  igual("quem trocou fica com o outro dado; quem não quis, com o Normal", pares, [{ dado: 9, pago: "recibo" }, { dado: 3 }]);
  igual("só o que foi pago deixa recibo", recibosDe(pares), ["recibo"]);
  let vezes = 0;
  const erro = await comEscolhas([{ dado: 2, outro: 9 }], async () => ({ ok: false, erro: "Já foi." }), async () => { vezes++; return null; });
  igual("erro de verdade não vira pergunta", [erro.erro, vezes], ["Já foi.", 0]);

  igual("recado de outra tela", [recadoDeJson({ solta: true }), recadoDeJson({ resposta: { id: "a", pago: 3 } }), recadoDeJson({ pergunta: { id: "a" } }), recadoDeJson(null)], [{ solta: true }, { resposta: { id: "a", pago: null } }, null, null]);
  const q = { id: "a", tokenId: "t1", nome: "Kael", vez: 0, de: 5, para: 9, ate: 10 };
  igual("a pergunta chega inteira", recadoDeJson(JSON.parse(JSON.stringify({ pergunta: q }))), { pergunta: q });

  const magia = { slug: "x", nome: "X", estatisticas: { tipo_magia: "ataque", resolucao: "ataque", periciaTeste: "pontaria", atributoAtaque: "vertente" }, efeitos: [] } as never;
  igual("magia com acerto rola os dois dados na ficha", formulasDaConjuracao(magia, [], 2).map((f) => f.tipo), ["ataque", "sobrecarga"]);
  const log = rolagemDoAcerto({ attackSkill: "pontaria", attackAttribute: "vertente", diceCount: 2, dice: [4], highestDie: 4, skillValue: 3, modifiersTotal: 0, total: 9 }, 8, { id: "c", nome: "Kael" }, "X");
  igual("e o cartão do chat guarda o segundo", [log.regra, log.dadoSobrecarga, log.total, log.pericia], ["1d10", 8, 9, "Pontaria"]);

  console.log(`\n${total - falhas}/${total}`);
  process.exit(falhas ? 1 : 0);
}
void rodar();
