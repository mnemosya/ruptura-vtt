/**
 * Paredes traçadas: geometria, ímã e passagens fechadas para o aviso de movimento.
 *
 * Uso: npx tsx tests/unit/test-vtt-paredes.ts
 */

import { type Hex, hexKey, hexParaPixel } from "../../src/lib/vtt/hex";
import {
  type AberturaParede, aberturaDeLinha, aberturaSobPonto, barreirasDasParedes, chavePassagem, comprimentoMetros, distanciaMetros, endireitar,
  formatarMetros, imantar, lugarDaAbertura, paredeDeLinha, paredeSobPonto, pontasAbertura, pontosParedeValidos, quadradoSala, retanguloSala,
  tNoTrecho, type ParedeCena,
} from "../../src/features/vtt/dominio/paredes";
import { bloqueiosNaRota, encontrarMenorCaminhoHex } from "../../src/features/vtt/dominio/pathfindingHex";
import { iniciarArrastoToken, moverDestino } from "../../src/features/vtt/dominio/arrastoToken";
import { pegadaPadrao } from "../../src/features/vtt/dominio/pegada";

let passou = 0, falhou = 0;
function ok(criterio: string, cond: boolean, detalhe = "") {
  if (cond) { passou++; console.log(`ok - ${criterio}${detalhe ? `: ${detalhe}` : ""}`); }
  else { falhou++; console.error(`FALHA - ${criterio}${detalhe ? `: ${detalhe}` : ""}`); }
}

const h = (q: number, r: number): Hex => ({ q, r });
const parede = (pontos: { q: number; r: number }[], bloqueia = true, id = "w"): ParedeCena => ({ id, sceneId: "s", tipo: "parede", pontos, bloqueiaMovimento: bloqueia, revision: 1 });
// Ponto do meio entre dois centros: a parede vertical passa entre eles.
const meio = (a: Hex, b: Hex) => ({ q: (a.q + b.q) / 2, r: (a.r + b.r) / 2 });

// ── comprimento e rótulo
ok("um passo entre centros mede 1 m", Math.abs(comprimentoMetros([h(0, 0), h(1, 0)]) - 1) < 1e-9);
ok("formata com vírgula", formatarMetros(9.27) === "9,3 m", formatarMetros(9.27));
ok("formata inteiro sem ,0", formatarMetros(4.0) === "4 m", formatarMetros(4));

// ── validação de linha externa
ok("linha válida vira parede", paredeDeLinha({ id: "a", scene_id: "s", tipo: "parede", pontos: [{ q: 0, r: 0 }, { q: 1, r: 0 }], bloqueia_movimento: true, revision: 1 }) !== null);
ok("tipo desconhecido não vira parede", paredeDeLinha({ id: "a", scene_id: "s", tipo: "muro", pontos: [{ q: 0, r: 0 }, { q: 1, r: 0 }], bloqueia_movimento: true, revision: 1 }) === null);
ok("um ponto só é recusado", !pontosParedeValidos([{ q: 0, r: 0 }]));
ok("ponto não finito é recusado", !pontosParedeValidos([{ q: 0, r: 0 }, { q: Infinity, r: 0 }]));

// ── sala: fechada, 5 pontos, começa e termina no mesmo lugar
const sala = retanguloSala(h(0, 0), h(3, 2));
ok("sala fecha", sala.length === 5 && Math.abs(sala[0].q - sala[4].q) < 1e-9 && Math.abs(sala[0].r - sala[4].r) < 1e-9);

// ── ímã: ponta antes do meio; T quando não há ponta perto
const w1 = parede([h(0, 0), h(4, 0)], true, "w1");
const perto = imantar({ q: 0.05, r: 0.02 }, [w1], 0.3);
ok("gruda na ponta", perto?.tipo === "ponta" && perto.ponto.q === 0, JSON.stringify(perto));
const noMeio = imantar({ q: 2, r: 0.1 }, [w1], 0.3);
ok("gruda no meio (T)", noMeio?.tipo === "meio" && Math.abs(noMeio.ponto.r) < 1e-9, JSON.stringify(noMeio));
ok("longe não gruda", imantar({ q: 2, r: 2 }, [w1], 0.3) === null);
ok("ignora a própria parede", imantar({ q: 0.05, r: 0 }, [w1], 0.3, "w1") === null);
ok("seleciona a parede sob o clique", paredeSobPonto({ q: 2, r: 0.05 }, [w1], 0.3)?.id === "w1");

// ── passagens: parede entre (0,0) e (1,0) fecha essa passagem e nenhuma longe dali
const a = h(0, 0), b = h(1, 0);
const m = meio(a, b);
// Segmento curto perpendicular à reta a→b, passando pelo meio.
const pa = hexParaPixel(a, 1), pb = hexParaPixel(b, 1);
const nx = -(pb.y - pa.y), ny = pb.x - pa.x; const l = Math.hypot(nx, ny);
const mm = hexParaPixel(m as Hex, 1);
const toAx = (x: number, y: number) => ({ q: (Math.sqrt(3) / 3) * x - y / 3, r: (2 / 3) * y });
const curta = parede([toAx(mm.x + (nx / l) * 0.4, mm.y + (ny / l) * 0.4), toAx(mm.x - (nx / l) * 0.4, mm.y - (ny / l) * 0.4)]);
const bar = barreirasDasParedes([curta]);
ok("fecha a passagem cruzada", bar.has(chavePassagem(a, b)), [...bar].join(" "));
ok("não fecha passagem longe", !bar.has(chavePassagem(h(3, 3), h(4, 3))));
ok("parede que não bloqueia não fecha nada", barreirasDasParedes([parede(curta.pontos, false)]).size === 0);

// Uma parede longa vertical entre as colunas q=0 e q=1 (de r=-3 a r=3)
const longa = parede([toAx(mm.x, mm.y - 6), toAx(mm.x, mm.y + 6)]);
const barL = barreirasDasParedes([longa]);
const terrenoVazio = new Map<string, "dificil" | "bloqueado">();

// ── aviso no arrasto: atravessar marca o passo; contornar não
const pegada = pegadaPadrao("medio");
const r1 = bloqueiosNaRota([a, b], pegada, terrenoVazio, barL);
ok("arrasto que cruza a parede avisa", r1.passos[1] === true && r1.celulas.some((c) => hexKey(c) === hexKey(b)));
const r2 = bloqueiosNaRota([a, h(-1, 1)], pegada, terrenoVazio, barL);
ok("passo do mesmo lado não avisa", r2.passos[1] === false);
const arr = moverDestino(iniciarArrastoToken("t", a), b, { terreno: terrenoVazio, ocupados: new Set(), largura: 20, altura: 20, barreiras: barL });
ok("arrastar através da parede continua possível (consultivo)", arr.rota.length === 2 && arr.passosBloqueados[1] === true);

// ── caminho automático contorna quando a parede é curta
const cam = encontrarMenorCaminhoHex({ origem: h(0, 5), destino: h(1, 5), terreno: terrenoVazio, ocupados: new Set(), largura: 20, altura: 20, barreiras: barreirasDasParedes([parede(curta.pontos.map((p) => ({ q: p.q - 2.5, r: p.r + 5 })))]) });
ok("caminho existe ao redor de parede curta", cam.encontrado);
const direto = encontrarMenorCaminhoHex({ origem: a, destino: b, terreno: terrenoVazio, ocupados: new Set(), largura: 20, altura: 20, barreiras: bar });
ok("caminho contorna a parede curta", direto.encontrado && direto.hexes.length > 2, JSON.stringify(direto.hexes));

// ── aberturas: porta e janela num trecho
const linhaAb = { id: "p", wall_id: "w", scene_id: "s", tipo: "porta", segmento: 0, t: 0.5, largura_m: 1, estado: "fechada", revision: 1 };
ok("porta com estado vira abertura", aberturaDeLinha(linhaAb) !== null);
ok("porta sem estado é recusada", aberturaDeLinha({ ...linhaAb, estado: null }) === null);
ok("janela não tem estado", aberturaDeLinha({ ...linhaAb, tipo: "janela", estado: null }) !== null && aberturaDeLinha({ ...linhaAb, tipo: "janela" }) === null);
ok("grade não é vão", aberturaDeLinha({ ...linhaAb, tipo: "grade" }) === null);

const comprida = parede([h(0, 0), h(6, 0)], true, "w");
const lugar = lugarDaAbertura({ q: 3, r: 0.05 }, [comprida], 0.3, 1);
ok("clique perto da parede acha o lugar", lugar?.parede.id === "w" && lugar.segmento === 0 && Math.abs(lugar.t - 0.5) < 0.01);
ok("longe da parede não abre vão", lugarDaAbertura({ q: 3, r: 2 }, [comprida], 0.3, 1) === null);
const naPonta = lugarDaAbertura({ q: 0.05, r: 0 }, [comprida], 0.3, 2);
ok("na ponta o vão recua para dentro do trecho", !!naPonta && Math.abs(naPonta.t - 1 / 6) < 1e-6, String(naPonta?.t));
const curtinha = parede([h(0, 0), h(0.6, 0)], true, "c");
ok("trecho curto ganha vão do tamanho dele", Math.abs((lugarDaAbertura({ q: 0.3, r: 0 }, [curtinha], 0.3, 1)?.larguraM ?? 0) - 0.6) < 1e-6);

const porta = (estado: AberturaParede["estado"], tipo: AberturaParede["tipo"] = "porta"): AberturaParede =>
  ({ id: "p", paredeId: "w", sceneId: "s", tipo, segmento: 0, t: 0.5, larguraM: 1, estado: tipo === "porta" ? estado : null, revision: 1 });
const pontas = pontasAbertura(comprida, porta("fechada"));
ok("pontas do vão medem a largura", !!pontas && Math.abs(distanciaMetros(pontas[0], pontas[1]) - 1) < 1e-6);
ok("t no trecho acompanha o ponto", Math.abs(tNoTrecho({ q: 1.5, r: 0 }, comprida, 0) - 0.25) < 1e-6);
ok("clique no vão acha a abertura", aberturaSobPonto({ q: 3, r: 0.02 }, [comprida], [porta("fechada")], 0.3)?.id === "p");
ok("clique fora do vão não acha", aberturaSobPonto({ q: 5, r: 0 }, [comprida], [porta("fechada")], 0.3) === null);

// Porta no meio da parede longa, bem onde a reta a→b cruza.
const vaoLonga = (estado: AberturaParede["estado"], tipo: AberturaParede["tipo"] = "porta"): AberturaParede =>
  ({ id: "v", paredeId: longa.id, sceneId: "s", tipo, segmento: 0, t: 0.5, larguraM: 1, estado: tipo === "porta" ? estado : null, revision: 1 });
ok("porta aberta deixa passar", !barreirasDasParedes([longa], [vaoLonga("aberta")]).has(chavePassagem(a, b)));
ok("porta aberta não abre a parede toda", barreirasDasParedes([longa], [vaoLonga("aberta")]).has(chavePassagem(h(-1, 2), h(0, 2))));
ok("porta fechada segura", barreirasDasParedes([longa], [vaoLonga("fechada")]).has(chavePassagem(a, b)));
ok("porta trancada segura", barreirasDasParedes([longa], [vaoLonga("trancada")]).has(chavePassagem(a, b)));
ok("janela segura o movimento", barreirasDasParedes([longa], [vaoLonga(null, "janela")]).has(chavePassagem(a, b)));
// Parede vertical entre as colunas de h(3,2) e h(4,2), de y=0 a y=12; vão em y=3 (t = 0,25).
const xMeio = (hexParaPixel(h(3, 2), 1).x + hexParaPixel(h(4, 2), 1).x) / 2;
const corredor = parede([toAx(xMeio, 0), toAx(xMeio, 12)], true, "k");
const vaoK = (estado: AberturaParede["estado"]): AberturaParede => ({ id: "vk", paredeId: "k", sceneId: "s", tipo: "porta", segmento: 0, t: 0.25, larguraM: 1, estado, revision: 1 });
const rota = (estado: AberturaParede["estado"]) => encontrarMenorCaminhoHex({ origem: h(3, 2), destino: h(4, 2), terreno: terrenoVazio, ocupados: new Set(), largura: 30, altura: 30, barreiras: barreirasDasParedes([corredor], [vaoK(estado)]) });
const pelaPorta = rota("aberta"), semPorta = rota("fechada");
ok("caminho atravessa a porta aberta direto", pelaPorta.encontrado && pelaPorta.hexes.length === 2, JSON.stringify(pelaPorta.hexes));
ok("com a porta fechada o caminho dá a volta", semPorta.encontrado && semPorta.hexes.length > 2, String(semPorta.hexes.length));

// Shift: trecho reto.
const tela = (p: { q: number; r: number }) => hexParaPixel(p as Hex, 1);
const quase = (p: { q: number; r: number }, x: number, y: number) => Math.hypot(tela(p).x - x, tela(p).y - y) < 1e-6;
const O = toAx(0, 0);
ok("shift deita o trecho", quase(endireitar(toAx(10, 1.5), [O]).ponto, 10, 0));
ok("shift põe o trecho em pé", quase(endireitar(toAx(-1, 8), [O]).ponto, 0, 8));
ok("shift trava em 45°", quase(endireitar(toAx(5, 6), [O]).ponto, 5.5, 5.5));
const muroX = parede([toAx(10, -5), toAx(10, 5)], true, "mx");
const noMuro = endireitar(toAx(9.7, 1), [O], { paredes: [muroX], raioMetros: 0.5 });
ok("reta com ímã para onde cruza a parede, sem entortar", quase(noMuro.ponto, 10, 0) && noMuro.encaixe?.tipo === "meio");
ok("sem ímã a reta não gruda", quase(endireitar(toAx(9.7, 1), [O], { paredes: [muroX] }).ponto, 9.7, 0));
ok("reta para alinhada com o começo do traço", quase(endireitar(toAx(0.3, 6.4), [toAx(10, 6)], { raioMetros: 0.5, alinhar: O }).ponto, 0, 6));
ok("quina entre dois trechos endireita os dois", quase(endireitar(toAx(9.5, 0.6), [O, toAx(10, 8)], { raioMetros: 0.5 }).ponto, 10, 0));
ok("canto reto se deixa puxar, com um dos trechos reto", quase(endireitar(toAx(13, 0.6), [O, toAx(10, 8)], { raioMetros: 0.5 }).ponto, 13, 0));
const quad = quadradoSala(O, toAx(-3, 7));
ok("sala com shift é quadrada", quad.length === 5 && quase(quad[2], -7, 7));

console.log(`\n${passou} ok, ${falhou} falha(s).`);
if (falhou) process.exit(1);
