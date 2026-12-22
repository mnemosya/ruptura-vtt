/** A luz anda junto com o token. Uso: npx tsx tests/unit/test-vtt-viagem-da-luz.ts */
import type { MovimentoVisualToken } from "../../src/features/vtt/dominio/animacaoToken";
import { dentroDoPoligono, type P, paraMundo, poligonoVisivel, type Segmento, seVe } from "../../src/features/vtt/dominio/visao";
import {
  comprimento, criarTrajeto, duracaoDaLuz, esticarFio, lugarDaLuz, type LugarDaLuz, noFio, pontoDoTrajeto, prepararCampo, verDe, vistasMacias,
} from "../../src/features/vtt/dominio/viagemDaLuz";

let passou = 0, falhou = 0;
const ok = (nome: string, cond: boolean, det = "") => { if (cond) { passou++; console.log(`ok - ${nome}`); } else { falhou++; console.error(`FALHA - ${nome} ${det}`); } };

// Subir reto na tela é zigue-zague na grade.
const rota = Array.from({ length: 8 }, (_, i) => ({ q: Math.ceil(i / 2), r: -i })), fimDaRota = rota[7];
const mov = (extra: Partial<MovimentoVisualToken> = {}): MovimentoVisualToken => ({
  movementId: "m", tokenId: "t", rota, pesos: rota.slice(1).map(() => 1), inicio: 1000, duracao: 770, origem: rota[0], destino: fimDaRota, ...extra,
});
const naOrigem: LugarDaLuz = { q: 0, r: 0, viagem: null };
const parado = { q: 0, r: 0, offsetQ: 0, offsetR: 0 }, chegou = { ...fimDaRota, offsetQ: 0.2, offsetR: 0 };

ok("na mão de alguém: a luz fica na origem", lugarDaLuz(naOrigem, parado, mov({ mola: { resposta: 0.3, aoVivo: true } })) === naOrigem);
{
  const l = lugarDaLuz(naOrigem, chegou, mov({ de: { x: 1, y: 1 } }));
  ok("solto: viaja para o ponto exato, no ritmo próprio", l.q === fimDaRota.q + 0.2 && l.viagem?.caminhada === null && l.saindoDe?.q === 0);
  ok("a mesma pergunta dá o mesmo objeto", lugarDaLuz(l, chegou, mov({ de: { x: 1, y: 1 } })) === l);
  const depois = lugarDaLuz(l, chegou, undefined);
  ok("assentou o token: a viagem da luz continua a mesma", depois.viagem === l.viagem && depois.q === l.q && !depois.saindoDe && lugarDaLuz(depois, chegou, undefined) === depois);
}
ok("solto por outra pessoa: viaja também", lugarDaLuz(naOrigem, parado, mov({ mola: { resposta: 0.24 } })).viagem?.caminhada === null);
ok("andando pela rota: no tempo do token", lugarDaLuz(naOrigem, parado, mov()).viagem?.caminhada?.duracao === 770);
{
  const pts = rota.map(paraMundo), fio = esticarFio(pts, []);
  ok("sem parede no meio, a rota em zigue-zague vira uma reta", fio.length === 2 && comprimento(fio) < comprimento(pts));
  const t = criarTrajeto(pts[0], pts[7], lugarDaLuz(naOrigem, chegou, mov({ de: { x: 0, y: 0 } })).viagem!, pts, [], 0);
  const p = Array.from({ length: 60 }, (_, i) => pontoDoTrajeto(t, i * 16).ponto), passos = p.slice(1).map((b, i) => Math.hypot(b.x - p[i].x, b.y - p[i].y));
  ok("nunca acelera depois de sair: assenta", passos.every((d, i) => !i || d <= passos[i - 1] + 1e-9));
  ok("nenhum quadro passa de um sexto do caminho", Math.max(...passos) < comprimento(fio) / 6, `${Math.max(...passos)}`);
  ok("leva o tempo combinado e para no destino", Math.abs(t.duracao - duracaoDaLuz(comprimento(fio))) < 1e-9 && pontoDoTrajeto(t, t.duracao).chegou && Math.hypot(p[59].x - pts[7].x, p[59].y - pts[7].y) < 1e-9);
}
{
  // Parede com porta: o fio passa pelo vão.
  const parede: Segmento[] = [{ a: { x: 0, y: 5 }, b: { x: 8, y: 5 } }, { a: { x: 11, y: 5 }, b: { x: 30, y: 5 } }];
  const pts: P[] = [{ x: 2, y: 1 }, { x: 5, y: 2 }, { x: 9.5, y: 4 }, { x: 9.5, y: 6 }, { x: 5, y: 8 }, { x: 2, y: 9 }];
  const fio = esticarFio(pts, parede);
  ok("o fio passa pela porta, nunca pela parede", fio.slice(1).every((b, i) => seVe(fio[i], b, parede)), JSON.stringify(fio));
  const giros = fio.slice(2).map((c, i) => { const a = fio[i], b = fio[i + 1]; const g = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)); return Math.min(g, 2 * Math.PI - g); });
  ok("as quinas são arredondadas", Math.max(...giros) < 1, `${Math.max(...giros)}`);
  ok("noFio devolve as pontas", noFio(fio, 0).x === 2 && noFio(fio, 1).y === 9);

  const caixa = { minX: 0, minY: 0, maxX: 30, maxY: 20 }, campo = prepararCampo(parede, caixa);
  const lento = poligonoVisivel(pts[0], parede, caixa), v = verDe(campo, pts[0]);
  const rapido = Array.from({ length: v.length / 2 }, (_, i) => ({ x: v[i * 2], y: v[i * 2 + 1] }));
  let difere = 0;
  for (let x = 0.37; x < 30; x += 0.71) for (let y = 0.29; y < 20; y += 0.67) if (dentroDoPoligono({ x, y }, lento) !== dentroDoPoligono({ x, y }, rapido)) difere++;
  ok("a vista rápida é a mesma de poligonoVisivel", difere === 0, `${difere}`);
  ok("fora da cena não vê nada", verDe(campo, { x: -1, y: 0 }).length === 0);
  const rente = { x: 4, y: 4.8 };
  ok("a borda macia não vaza pela parede", vistasMacias(campo, parede, rente).every((w) => {
    const pol = Array.from({ length: w.length / 2 }, (_, i) => ({ x: w[i * 2], y: w[i * 2 + 1] }));
    return !dentroDoPoligono({ x: 4, y: 5.5 }, pol);
  }));
}
{
  const muitas: Segmento[] = Array.from({ length: 300 }, (_, i) => ({ a: { x: 1 + (i % 25) * 4, y: 1 + Math.floor(i / 25) * 5 }, b: { x: 3 + (i % 25) * 4, y: 2 + Math.floor(i / 25) * 5 } }));
  const caixa = { minX: 0, minY: 0, maxX: 104, maxY: 62 }, campo = prepararCampo(muitas, caixa);
  vistasMacias(campo, muitas, { x: 50, y: 30.5 });
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) vistasMacias(campo, muitas, { x: 50 + i / 10, y: 30.5 });
  const ms = (performance.now() - t0) / 20;
  ok("300 paredes soltas ainda cabem num quadro", ms < 12, `${ms.toFixed(1)} ms`);
  console.log(`   (300 paredes: ${ms.toFixed(1)} ms por quadro)`);
}
console.log(`\n${passou} ok, ${falhou} falha(s).`);
process.exit(falhou ? 1 : 0);
