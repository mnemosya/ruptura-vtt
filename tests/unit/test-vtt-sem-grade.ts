/**
 * Mapa sem grade: medida em linha reta, corpo circular, registro no banco.
 *
 * Uso: npx tsx tests/unit/test-vtt-sem-grade.ts
 */

import { type Hex, hexDistancia, hexKey, hexParaPixel } from "../../src/lib/vtt/hex";
import {
  adensar, ancorar, corpoDoToken, corpoNaArea, corposSobrepostos, distanciaEntreCorpos, limparCaminho, medirLivre,
  caminhoDaTrilha, estenderTrilha, iniciarTrilha, pesosDoTrajeto, pousar, raioDaPegada, rotaLogica, textoDaMedida, usaGradeNasCamadas,
} from "../../src/features/vtt/dominio/semGrade";
import { comprimentoMetros, distanciaMetros, type TrechoFechado } from "../../src/features/vtt/dominio/paredes";
import { pegadaPadrao, projetarPegada } from "../../src/features/vtt/dominio/pegada";
import type { TipoTerreno } from "../../src/features/vtt/dominio/movimento";

let passou = 0, falhou = 0;
function ok(criterio: string, cond: boolean, detalhe = "") {
  if (cond) { passou++; console.log(`ok - ${criterio}`); }
  else { falhou++; console.error(`FALHA - ${criterio}${detalhe ? `: ${detalhe}` : ""}`); }
}
const perto = (a: number, b: number, e = 0.06) => Math.abs(a - b) <= e;
const h = (q: number, r: number): Hex => ({ q, r });
const medio = pegadaPadrao("medio"), grande = pegadaPadrao("grande"), enorme = pegadaPadrao("enorme");
const contigua = (r: Hex[]) => r.every((c, i) => i === 0 || hexDistancia(r[i - 1], c) === 1);
const vazio = new Map<string, TipoTerreno>();

ok("sem entrada gravada, a cena usa grade", usaGradeNasCamadas({}) && usaGradeNasCamadas(null));
ok("grade invisível = sem grade", !usaGradeNasCamadas({ grade: { visivel: false } }));

// ── medida
const m1 = medirLivre([h(0, 0), h(1, 1)], vazio);
ok("na diagonal mede 1,7 m, não 2 casas", textoDaMedida(m1.metros, m1.custo) === "1,7 m", textoDaMedida(m1.metros, m1.custo));
ok("mede menos que uma célula", perto(medirLivre([{ q: 0.1, r: 0 }, { q: 0.4, r: 0 }], vazio).metros, 0.3, 1e-6));
const dificil = new Map<string, TipoTerreno>([[hexKey(h(2, 0)), "dificil"]]);
const m2 = medirLivre([h(0, 0), h(4, 0)], dificil);
ok("terreno difícil dobra só o pedaço dentro dele", perto(m2.metros, 4, 1e-6) && perto(m2.custo, 5, 0.11), `${m2.custo}`);
const m3 = medirLivre([h(0, 0), h(4, 0)], vazio, [{ centro: h(2, 0), raio: 0.5 }]);
ok("passar por uma criatura dobra o pedaço do corpo dela", perto(m3.custo, 5, 0.11), `${m3.custo}`);
ok("a criatura na ponta não encarece", perto(medirLivre([h(0, 0), h(4, 0)], vazio, [{ centro: h(4, 0), raio: 0.5 }]).custo, 4, 1e-6));
const m4 = medirLivre([h(0, 0), h(4, 0)], new Map([[hexKey(h(2, 0)), "bloqueado" as TipoTerreno]]));
ok("terreno bloqueado avisa e não encarece", m4.atravessaBloqueio && perto(m4.custo, 4, 1e-6));

// ── caminho
const tremor = [h(0, 0), { q: 1, r: 0.2 }, { q: 2, r: -0.15 }, { q: 3, r: 0.1 }, h(4, 0)];
ok("tremor da mão vira reta", limparCaminho(tremor).length === 2);
const contorno = [h(0, 0), h(1, 2), h(4, 0)];
ok("contorno de propósito fica", limparCaminho(contorno).length === 3);
ok("não corta por cima da parede", limparCaminho(tremor, 0.45, (a, b) => distanciaMetros(a, b) > 2.5).length > 2);
const denso = adensar(contorno);
ok("adensar não muda o comprimento", perto(comprimentoMetros(denso), comprimentoMetros(contorno), 1e-6) && denso.length > 4);
ok("pesos somam os metros", perto(pesosDoTrajeto(denso).reduce((a, b) => a + b, 0), comprimentoMetros(contorno), 1e-6));

// ── corpo
ok("token de uma célula ocupa meio metro de raio", perto(raioDaPegada(medio), 0.5, 1e-9));
ok("enorme ocupa 1,5 m de raio", perto(raioDaPegada(enorme), 1.5, 1e-9));
ok("a 1 m, lado a lado, não se sobrepõem", !corposSobrepostos(corpoDoToken(h(0, 0), medio), corpoDoToken(h(1, 0), medio)));
ok("a 50 cm, sim", corposSobrepostos(corpoDoToken(h(0, 0), medio), corpoDoToken({ q: 0.5, r: 0 }, medio)));
ok("lado a lado = 1 m", distanciaEntreCorpos(corpoDoToken(h(0, 0), medio), corpoDoToken(h(1, 0), medio)) === 1);
ok("a 5,3 m = 5 m", distanciaEntreCorpos(corpoDoToken(h(0, 0), medio), corpoDoToken({ q: 5.3, r: 0 }, medio)) === 5);
ok("o corpo grande encurta a distância", distanciaEntreCorpos(corpoDoToken(h(0, 0), enorme), corpoDoToken(h(5, 0), medio)) === 4);

// ── registro no banco
const p1 = ancorar({ q: 2.3, r: 1.2 }, medio, new Set())!;
ok("âncora + deslocamento devolvem o ponto exato", perto(p1.ancora.q + p1.offset.q, 2.3, 1e-6) && perto(p1.ancora.r + p1.offset.r, 1.2, 1e-6));
const p2 = ancorar({ q: 2.3, r: 1.2 }, medio, new Set([hexKey(p1.ancora)]))!;
ok("célula de outro token: registra na vizinha, no mesmo ponto", hexKey(p2.ancora) !== hexKey(p1.ancora) && perto(p2.ancora.q + p2.offset.q, 2.3, 1e-6)
  && Math.abs(p2.offset.q) <= 1 && Math.abs(p2.offset.r) <= 1);
ok("nunca registra do outro lado da parede", ancorar(h(0, 0), medio, new Set(), () => false) === null);
const r1 = rotaLogica(h(0, 0), h(0, 0), medio, new Set([hexKey(h(1, 0))]))!;
ok("mexer dentro da célula vira ir e voltar a uma vizinha livre", r1.length === 3 && contigua(r1) && hexKey(r1[1]) !== "1,0");
const muro = new Set([hexKey(h(2, 0)), hexKey(h(2, -1)), hexKey(h(1, 1))]);
const r2 = rotaLogica(h(0, 0), h(4, 0), medio, muro)!;
ok("a rota do banco desvia dos outros tokens", contigua(r2) && !r2.some((c) => muro.has(hexKey(c))) && hexKey(r2[r2.length - 1]) === "4,0");
const r3 = rotaLogica(h(0, 0), h(5, 0), grande, muro)!;
ok("com o corpo inteiro de um token grande", contigua(r3) && !r3.slice(1).some((c) => projetarPegada(c, grande).some((x) => muro.has(hexKey(x)))));
ok("cercado: sem rota", rotaLogica(h(0, 0), h(0, 0), medio, new Set(["1,0", "1,-1", "0,-1", "-1,0", "-1,1", "0,1"])) === null);

// ── o token na mão
const mao = (pontos: { q: number; r: number }[], trechos: TrechoFechado[] = [], atravessa = false) =>
  adensar(pontos, 0.1).slice(1).reduce((t, p) => estenderTrilha(t, p, trechos, atravessa), iniciarTrilha(pontos[0]));
const reta = mao([h(0, 0), h(5, 0)]);
ok("arrasto reto: um trecho só, até o ponto exato da mão", caminhoDaTrilha(reta, []).length === 2 && reta.ponta.q === 5);
const volta = mao([h(0, 0), h(5, 0), { q: 2.5, r: 0 }]);
ok("voltar por cima do caminho corta o que sobrou", perto(comprimentoMetros(caminhoDaTrilha(volta, [])), 2.5, 0.05), `${comprimentoMetros(caminhoDaTrilha(volta, []))}`);
const curva = mao([h(0, 0), h(3, 0), h(3, 3)]);
ok("a quina feita de propósito fica", perto(comprimentoMetros(caminhoDaTrilha(curva, [])), 6, 0.35) && caminhoDaTrilha(curva, []).length >= 3);
// Parede vertical em x = 2,5 células, com um vão de 1 m fora do eixo das células.
const x = hexParaPixel({ q: 2.5, r: 0 }, 1).x;
const vao: TrechoFechado[] = [[{ x, y: -20 }, { x, y: -0.4 }, "parede"], [{ x, y: 1.4 }, { x, y: 20 }, "parede"]];
const presa = mao([{ q: 0, r: -1 }, { q: 5, r: -1 }], vao);
ok("a parede segura", presa.barrado && hexParaPixel(presa.ponta, 1).x < x && hexParaPixel(presa.ponta, 1).x > x - 0.8);
const depois = estenderTrilha(estenderTrilha(presa, { q: 5, r: -1 }, vao), { q: 5, r: -1 }, vao);
ok("mão parada do outro lado: o token não vai se enfiando na parede", perto(depois.ponta.q, presa.ponta.q, 1e-9));
const pelaPorta = mao([h(0, 0), { q: 1.8, r: 0.35 }, { q: 3.2, r: 0.35 }, h(5, 0)], vao);
ok("passa pelo vão onde ele está, sem alinhar com célula", !pelaPorta.barrado && perto(pelaPorta.ponta.q, 5, 1e-6));
ok("Alt atravessa e fica anotado", mao([{ q: 0, r: -1 }, { q: 5, r: -1 }], vao, true).atravessou);
ok("com o grupo, a parede segura por qualquer um deles",
  estenderTrilha(iniciarTrilha(h(0, 0)), { q: 1.5, r: 0 }, vao, false, [h(0, 0), { q: 2, r: -1 }]).barrado);

const eu = { tokenId: "a", celula: h(0, 0), exato: h(0, 0), pegada: medio };
const s1 = pousar([h(0, 0), { q: 0.3, r: 0.1 }], [eu], [], new Set())!;
ok("um empurrãozinho dentro da célula é movimento", s1.pousos[0].rota.length === 3 && perto(s1.pousos[0].offset.q, 0.3, 1e-6));
const outro = corpoDoToken(h(4, 0), medio), dele = new Set(["4,0"]);
const s2 = pousar([h(0, 0), h(4, 0)], [eu], [outro], dele)!;
ok("soltar em cima de alguém para encostado", perto(s2.caminho[1].q, 3.2, 0.11) && contigua(s2.pousos[0].rota) && !s2.pousos[0].rota.some((c) => dele.has(hexKey(c))), `${s2.caminho[1].q}`);
// Encostou por pouco: escorrega para o lado em vez de voltar o caminho.
const sLado = pousar([h(0, 0), { q: 3.7, r: 0.6 }], [eu], [outro], dele)!;
const fimLado = sLado.caminho[sLado.caminho.length - 1];
ok("sobreposição pequena escorrega até o vão ao lado", distanciaMetros(fimLado, { q: 3.7, r: 0.6 }) <= 0.41
  && !corposSobrepostos(corpoDoToken(fimLado, medio), outro), JSON.stringify(fimLado));
const s3 = pousar([h(0, 0), h(8, 0)], [eu], [outro], dele)!;
ok("passar por alguém pode", perto(s3.caminho[1].q, 8, 1e-6) && !s3.pousos[0].rota.some((c) => dele.has(hexKey(c))));
const dupla = pousar([h(0, 0), { q: 3.4, r: 0.2 }], [eu, { tokenId: "b", celula: h(1, 0), exato: { q: 0.9, r: 0.1 }, pegada: medio }], [], new Set())!;
const fim = dupla.pousos.map((p) => { const c = p.rota[p.rota.length - 1]; return { q: c.q + p.offset.q, r: c.r + p.offset.r, k: hexKey(c) }; });
ok("o grupo mantém a distância exata e células distintas", perto(fim[1].q - fim[0].q, 0.9, 2e-3) && perto(fim[1].r - fim[0].r, 0.1, 2e-3) && fim[0].k !== fim[1].k);
ok("o trajeto sai do ponto exato e chega no ponto exato", perto(dupla.pousos[1].trajeto[0].q, 0.9, 1e-9)
  && perto(dupla.pousos[1].trajeto.at(-1)!.q, fim[1].q, 2e-3));

// ── área
const disco = { forma: "disco" as const, centro: hexParaPixel(h(0, 0), 26), raio: 3 * Math.sqrt(3) * 26 };
ok("área pega quem tem metade do corpo dentro", corpoNaArea(corpoDoToken({ q: 2.8, r: 0 }, medio), disco, 26) && !corpoNaArea(corpoDoToken({ q: 3.3, r: 0 }, medio), disco, 26));
const linha = { forma: "segmento" as const, a: hexParaPixel(h(0, 0), 26), b: hexParaPixel(h(5, 0), 26) };
ok("linha pega quem ela toca", corpoNaArea(corpoDoToken({ q: 2, r: 0.4 }, medio), linha, 26) && !corpoNaArea(corpoDoToken({ q: 2, r: 0.8 }, medio), linha, 26));

console.log(`\n${passou} ok, ${falhou} falha(s)`);
if (falhou) process.exit(1);
