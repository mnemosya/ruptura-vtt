/** Desvio da Trajetória Serpentina: vagas, pedidos aceitos, soma no mesmo destino, o que a troca lê e o arco. */
import assert from "node:assert/strict";
import { arcoDoDesvio, arcoLivre, erroNosDesvios, extraDoDesvio, porDestino, quaisDisparos, vagasDecididas, vagasDoDesvio } from "../../src/features/vtt/combate/serpentina";
import { lerTrocas, oQueFaltaNaTroca, somaDosExtras } from "../../src/features/vtt/combate/troca";
import type { TableLogEntry } from "../../src/lib/table";

let n = 0;
const igual = (nome: string, a: unknown, b: unknown) => { assert.deepEqual(a, b, nome); n++; };
const ab = [{ tokenId: "a", disparos: 1 }, { tokenId: "b", disparos: 1 }];

igual("Spiral: uma vaga por disparo", vagasDoDesvio([{ tokenId: "a", disparos: 2 }, { tokenId: "b", disparos: 1 }], true).map((v) => `${v.nome}${v.de}`), ["1a", "2a", "3b"]);
igual("as outras Sidewinder: uma vaga por criatura", vagasDoDesvio([{ tokenId: "a", disparos: 3 }], false), [{ de: "a", disparos: 3, nome: "1 a 3" }]);
igual("não desviar vale", erroNosDesvios(ab, true, []), null);
igual("cada disparo pode ir a um lugar", erroNosDesvios([{ tokenId: "a", disparos: 2 }], true, [{ de: "a", para: "c", disparos: 1 }, { de: "a", para: "d", disparos: 1 }]), null);
igual("em quem já foi atingido também vale", erroNosDesvios(ab, true, [{ de: "a", para: "b", disparos: 1 }]), null);
igual("recusa mais desvios que disparos, a si mesmo e origem que não acertou", [[{ de: "a", para: "c", disparos: 2 }], [{ de: "a", para: "a", disparos: 1 }], [{ de: "z", para: "c", disparos: 1 }], [{ de: "a", para: "c", disparos: 0.5 }]].map((d) => erroNosDesvios(ab, true, d) !== null), [true, true, true, true]);
igual("sem repartir, vão todos juntos", [erroNosDesvios([{ tokenId: "a", disparos: 3 }], false, [{ de: "a", para: "c", disparos: 1 }]) !== null, erroNosDesvios([{ tokenId: "a", disparos: 3 }], false, [{ de: "a", para: "c", disparos: 3 }])], [true, null]);
igual("dois disparos na mesma criatura somam", porDestino([{ de: "a", para: "c", disparos: 1 }, { de: "b", para: "c", disparos: 1 }]), [{ para: "c", disparos: 2, origens: ab }]);
igual("em quem já foi atingido soma metade dos dados e do fixo", [somaDosExtras([extraDoDesvio("1d8+2")!], [5]), somaDosExtras([extraDoDesvio("2d6")!], [3, 4]), somaDosExtras([extraDoDesvio("5")!], [])], [3, 3, 2]);

const dec = vagasDecididas([{ alvo: { tokenId: "a" }, disparos: 2, segue: [{ tokenId: "c", disparos: 1 }, { tokenId: "b", disparos: 1 }] }, { alvo: { tokenId: "b" }, disparos: 1, segue: [{ tokenId: "c", disparos: 1 }] }], true);
igual("cada metade diz de que disparo veio", ["b", "c", "a"].map((x) => quaisDisparos(dec, x)), ["do disparo 2", "dos disparos 1 e 3", null]);
igual("juntos, vão pelo nome do grupo; sozinho, não há número", [quaisDisparos(vagasDecididas([{ alvo: { tokenId: "a" }, disparos: 3, segue: [{ tokenId: "c", disparos: 3 }] }], false), "c"), quaisDisparos(vagasDecididas([{ alvo: { tokenId: "a" }, disparos: 1, segue: [{ tokenId: "c", disparos: 1 }] }], false), "c")], ["dos disparos 1 a 3", null]);

const quem = (id: string) => ({ tokenId: id, characterId: null, nome: id.toUpperCase(), pn: id !== "eu" });
const linha = (id: string, type: string, mais: Record<string, unknown>, em = 0) => ({ id: `l${id}${em}`, campaign_id: "c", character_id: null, type, visibility: "public", created_at: new Date(1e6 + em).toISOString(), payload: {
  troca: true, sceneId: "s", workflowId: id, grupoId: "g", grupoIndice: id === "a" ? 0 : 1, atacante: quem("eu"), alvoOriginal: quem(id), armaNome: "SW-22 Spiral", dadosAtaque: [8], dadoNormal: 8, totalAtaque: 14, disparos: 1, danoFormula: "1d8", danosDoDesvio: ["1d8", "2d8"], armaUsada: { slug: "x", subtipo: null, modo: null, propriedades: [] }, ...mais } }) as unknown as TableLogEntry;
const acertou = { margem: 5, acertou: true, bloqueou: false, defesaNome: "Esquivar", defesaTipo: "esquivar", totalDefesa: 9, regioesPermitidas: ["tronco"] }, errou = { ...acertou, margem: -2, acertou: false, regioesPermitidas: [] };
const ler = (...l: TableLogEntry[]) => lerTrocas([...l].reverse(), "s")[0];
const pendente = ler(linha("a", "attack_defended", acertou), linha("b", "attack_defended", acertou));
igual("Rajada dividida: os dois atingidos desviam", [pendente.fase, pendente.alvos.map((a) => a.desvia), oQueFaltaNaTroca(pendente)], ["regiao", [true, true], "EU escolhe para onde desvia"]);
igual("quem escapou não desvia nada", ler(linha("a", "attack_defended", acertou), linha("b", "attack_defended", errou)).alvos.map((a) => a.desvia), [true, false]);
igual("bloqueado também não", ler(linha("a", "attack_defended", { ...acertou, acertou: false, bloqueou: true })).alvos[0].desvia, false);
igual("decidido, a troca conta para onde foi", [[{ alvo: quem("c"), disparos: 1 }], []].map((segundos) => { const a = ler(linha("a", "attack_defended", { ...acertou, segundos })).alvos[0]; return [a.desvia, a.segue]; }), [[false, [{ tokenId: "c", disparos: 1 }]], [false, []]]);
igual("ataque de antes desta regra segue para o dano", ler(linha("a", "attack_defended", { ...acertou, danosDoDesvio: undefined })).alvos[0].desvia, false);

const A = { x: 0, y: 0, raio: 26.3 }, B = { x: 150, y: 0, raio: 26.3 }, um = arcoDoDesvio(A, B, 3, -1)!, dois = arcoDoDesvio(A, B, 3, 1)!;
igual("os dois lados são espelhos", [Math.round(um.inicio.x * 10) === Math.round(dois.inicio.x * 10), Math.round(um.inicio.y * 10) === -Math.round(dois.inicio.y * 10)], [true, true]);
igual("o número nasce no anel", Math.abs(Math.hypot(um.inicio.x, um.inicio.y) - 29) < 0.01, true);
igual("nada quebrado, de perto ou de longe", [30, 60, 90, 400].flatMap((x) => { const d = arcoDoDesvio(A, { ...B, x }, x / 48, 1); return d && /NaN|Infinity/.test(d.cheio + d.fio) ? [x] : []; }), []);
igual("encostados, o arco dá a volta por fora; no mesmo lugar, não há arco", [!!arcoDoDesvio(A, { ...B, x: 50 }, 1, 1), arcoDoDesvio(A, A, 0, 1)], [true, null]);
const P = (x: number, y: number) => ({ x, y, raio: 23 }), dentro = (p: { x: number; y: number }, t: { x: number; y: number }) => Math.hypot(p.x - t.x, p.y - t.y) < 23;
const colado = arcoLivre(P(0, 0), P(45, 0), 1, [], [])!;
igual("encostados, o número fica dentro de quem desvia, e só dele", [dentro(colado.inicio, P(0, 0)), dentro(colado.inicio, P(45, 0))], [true, false]);
igual("com alguém de um lado, o arco vai pelo outro", [arcoLivre(P(0, 0), P(45, 0), 1, [P(22, -40)], [])!.topo.y > 0, arcoLivre(P(0, 0), P(45, 0), 1, [P(22, 40)], [])!.topo.y < 0], [true, true]);
igual("o segundo do mesmo par vai pelo outro lado", Math.sign(arcoLivre(P(0, 0), P(45, 0), 1, [], [colado], colado.lado)!.topo.y), -Math.sign(colado.topo.y));
const vizinho = arcoLivre(P(0, 0), P(39, -22), 1, [], [colado])!;
igual("dois números do mesmo token não se cobrem", Math.hypot(vizinho.inicio.x - colado.inicio.x, vizinho.inicio.y - colado.inicio.y) >= 19, true);
console.log(`ok - ${n} conferências do desvio`);
