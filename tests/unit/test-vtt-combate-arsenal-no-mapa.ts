/**
 * O Arsenal que age no mapa: arremesso, dado por criatura, cones, o que o tiro
 * deixa, a cena de cada um e a mina escondida.
 * Uso: npx tsx tests/unit/test-vtt-combate-arsenal-no-mapa.ts
 */
import { idDaPeca, lancadaPor, ondeFicaCaida, pecasNaMao } from "../../src/features/vtt/combate/arremessadas";
import * as A from "../../src/features/vtt/combate/arsenalNoMapa";
import { magiaDoCombate } from "../../src/features/vtt/combate/magias";
import { cenaDaArma } from "../../src/features/vtt/combate/animacao/armas";
import { TIPO_DO_EXPLOSIVO } from "../../src/features/vtt/combate/animacao/magias/arsenal";
import { emMetros } from "../../src/features/vtt/combate/area";
import { dentroDoLugar } from "../../src/features/vtt/combate/efeitos";
import { coneDaMagia, linhaDaMagia } from "../../src/features/vtt/combate/mira";
import { paraMundo } from "../../src/features/vtt/dominio/visao";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const metros = (a: { q: number; r: number }, b: { q: number; r: number }) => { const p = emMetros(a), q = emMetros(b); return Math.hypot(p.x - q.x, p.y - q.y); };

// Arremesso: CD 10, e a falha desvia 1, 2 ou 3 m numa das seis direções.
igual("quem passa na CD 10 acerta o ponto", [10, 14].map(A.desvioDoArremesso), [0, 0]);
igual("a falha desvia de 1 a 3 m, mais quanto pior", [9, 8, 7, 4, 3, 0].map(A.desvioDoArremesso), [1, 1, 2, 2, 3, 3]);
igual("o desvio anda a distância certa, nas seis direções", [1, 2, 3].flatMap((m) => [1, 2, 3, 4, 5, 6].map((d) => Math.round(metros({ q: 0, r: 0 }, A.pontoDoDesvio({ q: 0, r: 0 }, m, d)) * 100) / 100 === m)).every(Boolean), true);
igual("as seis direções são diferentes", new Set([1, 2, 3, 4, 5, 6].map((d) => JSON.stringify(A.pontoDoDesvio({ q: 4, r: 4 }, 2, d)))).size, 6);

// Números do capítulo
const raio = (s: string) => magiaDoCombate(s)?.raio;
igual("raio de cada explosivo", ["granada_explosiva", "granada_criogenica", "granada_de_acido", "granada_de_choque", "granada_de_fumaca", "granada_de_luz", "granada_irritante", "granada_pem"].map((s) => raio(`explosivos_${s}`)), [2, 3, 3, 3, 5, 2, 2, 3]);
igual("mina e carga explodem em 2 m, contra CD 11", [A.MINA, A.CARGA_REMOTA].map((s) => { const m = magiaDoCombate(A.EXPLODE[s])!; return [m.raio, m.cd, m.teste, m.golpe?.dado, m.golpe?.mais?.dado, m.golpe?.sucesso]; }), [[2, 11, "Esquivar", "1d6", "1d6", "metade"], [2, 11, "Esquivar", "2d6", "1d6", "metade"]]);
igual("só granada rola arremesso", ["explosivos_granada_explosiva", A.MINA, A.CARGA_REMOTA].map((s) => A.dadosDoUso({ ...magiaDoCombate(s)! })), [[10, 6], [], []]);
igual("os cones gastam 2 cargas", Object.values(A.CONES), [{ magia: A.CLARAO, cargas: 2 }, { magia: A.ONDA, cargas: 2 }]);

// O cone: 45°, 4 m, a partir de quem atira
const c = coneDaMagia({ q: 5, r: 5 }, { q: 8, r: 5 }, 4, []), [meio, ...borda] = c.pol!;
igual("o cone sai de quem atira", meio, { q: 5, r: 5 });
igual("e vai até 4 m", borda.every((p) => Math.abs(metros(meio, p) - 4) < 0.01), true);
const angulo = (p: { q: number; r: number }) => { const a = emMetros(meio), b = emMetros(p); return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; };
igual("com 45° de abertura", Math.round(angulo(borda.at(-1)!) - angulo(borda[0])), 45);

// O que o tiro deixa, e a cena de cada flecha
const flecha = (s: string) => A.flechaDe(s);
const FLECHAS = ["armas_arpao", "armas_eletrica", "armas_explosiva", "armas_fixacao", "armas_armas_de_arremesso_e_disparo_flamejante", "armas_armas_de_arremesso_e_disparo_toxica_d8c52d", "armas_flecha_simples"];
igual("cada flecha do catálogo", FLECHAS.map(flecha), ["arpao", "eletrica", "explosiva", "fixacao", "flamejante", "toxica", null]);
igual("e a sua cena", FLECHAS.map((f) => cenaDaArma({ slug: "armas_arco_composto", subtipo: null, modo: null, propriedades: [], flecha: f }, false)), ["arpao", "flecha_eletrica", "flecha_explosiva", "fixacao", "flamejante", "toxica", "flecha"]);
igual("Criojetor e Incinerador deixam o chão marcado", ["armas_criojetor", "armas_incinerador", "armas_ofuscador"].map((s) => A.doTiroDe(s, null).fica ?? null), [A.CAMPO_CONGELADO, A.MAR_DE_FOGO, null]);
igual("Canhão de Plasma e flecha explosiva pegam em volta", [A.doTiroDe("armas_canhao_de_plasma", null).emVolta, A.doTiroDe("armas_arco_composto", "explosiva").emVolta], [{ magia: A.EXPANSAO, raio: 2 }, { magia: A.FLECHA_EXPLOSIVA, raio: 1 }]);
igual("todo explosivo tem cena de estouro", [...Object.keys(TIPO_DO_EXPLOSIVO)].every((s) => !!magiaDoCombate(s)) && Object.keys(A.NO_ARSENAL).filter((s) => s.startsWith("explos") && !A.ehInstalado(s)).every((s) => s in TIPO_DO_EXPLOSIVO), true);

// Linha de 1 m, para as armas que atravessam.
const eu = { q: 0, r: 0 }, reta = linhaDaMagia(eu, { q: 3, r: 0 }, 8, []), muro = [{ a: paraMundo({ q: 5, r: -2 }), b: paraMundo({ q: 3, r: 2 }) }], cortada = linhaDaMagia(eu, { q: 3, r: 0 }, 8, muro);
igual("a linha pega quem está nela, até o fim, e não quem está ao lado", [[2, 0], [7, 0], [10, 0], [2, 1], [-2, 0]].map(([q, r]) => dentroDoLugar({ q, r }, reta)), [true, true, false, false, false]);
igual("a parede corta a linha", [[2, 0], [7, 0]].map(([q, r]) => dentroDoLugar({ q, r }, cortada)), [true, false]);

// Arma arremessada: cada peça fica no chão com o ataque que a lançou.
const kit = { id: "k", itemSlug: "armas_facas_de_arremesso", quantidade: 1 }, faca = { id: "f", itemSlug: "armas_armas_corpo_a_corpo_faca", quantidade: 1 }, duas = [idDaPeca("k", "w1", 0), idDaPeca("k", "w1", 1)];
igual("o kit de 4 perde uma peça por arremesso; a faca sozinha sai da mão", [pecasNaMao([], kit), pecasNaMao(duas, kit), pecasNaMao(["k"], kit), pecasNaMao([idDaPeca("f", "w1", 0)], faca)], [4, 2, 0, 0]);
igual("o Desfazer acha só as peças daquele ataque", [...duas, idDaPeca("k", "w2", 0), "k"].map((x) => lancadaPor(x, "w1")), [true, true, false, false]);
igual("quem erra passa do alvo; quem acerta deixa a arma ao pé dele", [true, false].map((ok) => { const p = ondeFicaCaida({ x: 0, y: 0 }, { x: 5, y: 0 }, 0.45, ok, 0); return Math.hypot(p.x - 5, p.y) < 1 && p.x > 5; }), [true, false]);

console.log(falhas ? `\n${falhas} de ${total} falharam` : `\n${total} de ${total} ok`);
process.exit(falhas ? 1 : 0);
