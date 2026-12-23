/**
 * Visão: o que tapa a vista, polígono visível, frestas e Unir.
 *
 * Uso: npx tsx tests/unit/test-vtt-visao.ts
 */

import type { AberturaParede, ParedeCena } from "../../src/features/vtt/dominio/paredes";
import {
  acharFrestas, aberturaDeixaVer, alvosVistos, caixaDasCelulas, celulasDaCena, celulasVistas, dentroDoPoligono, portaAoAlcance, portasNoMapa, portasVistas, type Caixa, FRESTA_MAX_M, paraAxial, paraMundo, poligonoVisivel, seVe, segmentosQueTapam,
  unirFresta,
} from "../../src/features/vtt/dominio/visao";

let passou = 0, falhou = 0;
function ok(criterio: string, cond: boolean, detalhe = "") {
  if (cond) { passou++; console.log(`ok - ${criterio}${detalhe ? `: ${detalhe}` : ""}`); }
  else { falhou++; console.error(`FALHA - ${criterio}${detalhe ? `: ${detalhe}` : ""}`); }
}

const M = Math.sqrt(3); // 1 m no mundo de raio 1
/** Parede a partir de pontos em METROS no plano do mundo. */
const parede = (id: string, pts: [number, number][], tipo: ParedeCena["tipo"] = "parede"): ParedeCena =>
  ({ id, sceneId: "s", tipo, pontos: pts.map(([x, y]) => paraAxial({ x: x * M, y: y * M })), bloqueiaMovimento: true, revision: 1 });
const pm = (x: number, y: number) => ({ x: x * M, y: y * M });
const abertura = (paredeId: string, tipo: AberturaParede["tipo"], estado: AberturaParede["estado"], t = 0.5, larguraM = 1): AberturaParede =>
  ({ id: `${paredeId}-${tipo}`, paredeId, sceneId: "s", tipo, segmento: 0, t, larguraM, estado, revision: 1 });
const caixa: Caixa = { minX: -20 * M, minY: -20 * M, maxX: 20 * M, maxY: 20 * M };

// ── axial ↔ mundo ida e volta
const ida = paraMundo(paraAxial({ x: 3.3, y: -1.7 }));
ok("axial e mundo vão e voltam", Math.abs(ida.x - 3.3) < 1e-9 && Math.abs(ida.y + 1.7) < 1e-9);

// ── o que tapa: parede sim, grade não; janela e porta aberta abrem vão
const muro = parede("m", [[0, -5], [0, 5]]);
ok("parede tapa", segmentosQueTapam([muro]).length === 1);
ok("grade não tapa", segmentosQueTapam([parede("g", [[0, -5], [0, 5]], "grade")]).length === 0);
ok("janela deixa ver", aberturaDeixaVer({ tipo: "janela", estado: null }));
ok("porta fechada não deixa ver", !aberturaDeixaVer({ tipo: "porta", estado: "fechada" }));
ok("porta secreta não deixa ver", !aberturaDeixaVer({ tipo: "porta", estado: "secreta" }));
ok("porta aberta deixa ver", aberturaDeixaVer({ tipo: "porta", estado: "aberta" }));
ok("porta aberta parte a parede em dois", segmentosQueTapam([muro], [abertura("m", "porta", "aberta")]).length === 2);
ok("porta fechada mantém a parede inteira", segmentosQueTapam([muro], [abertura("m", "porta", "fechada")]).length === 1);

// ── seVe: através da parede não, pela porta aberta sim
const seg = segmentosQueTapam([muro]);
ok("não vê através da parede", !seVe(pm(-2, 3), pm(2, 3), seg));
ok("vê pelo lado de fora da parede", seVe(pm(-2, 6), pm(2, 6), seg));
const comPorta = segmentosQueTapam([muro], [abertura("m", "porta", "aberta", 0.5, 2)]);
ok("vê pela porta aberta", seVe(pm(-2, 0), pm(2, 0), comPorta));
ok("parede ao lado da porta ainda tapa", !seVe(pm(-2, 3), pm(2, 3), comPorta));
ok("vê pela janela", seVe(pm(-2, 0), pm(2, 0), segmentosQueTapam([muro], [abertura("m", "janela", null, 0.5, 2)])));

// ── polígono: sem paredes é a caixa; com parede, o outro lado some
const livre = poligonoVisivel(pm(0, 0), [], caixa);
const dentro = (pts: { x: number; y: number }[], q: { x: number; y: number }) => {
  let c = false;
  for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
    const pa = pts[a], pb = pts[b];
    if ((pa.y > q.y) !== (pb.y > q.y) && q.x < ((pb.x - pa.x) * (q.y - pa.y)) / (pb.y - pa.y) + pa.x) c = !c;
  }
  return c;
};
ok("sem parede, vê até perto da borda", dentro(livre, pm(19, 0)) && dentro(livre, pm(-19, 19)));
const comMuro = poligonoVisivel(pm(-2, 0), segmentosQueTapam([muro]), caixa);
ok("com parede, não vê o outro lado", !dentro(comMuro, pm(1, 0)) && !dentro(comMuro, pm(5, 3)));
ok("com parede, vê antes dela", dentro(comMuro, pm(-0.5, 0)));
ok("para trás continua até a borda", dentro(comMuro, pm(-19, 0)));
ok("vê por cima da ponta da parede", dentro(comMuro, pm(3, 16)));
const comJanela = poligonoVisivel(pm(-2, 0), segmentosQueTapam([muro], [abertura("m", "janela", null, 0.5, 2)]), caixa);
ok("pela janela, vê o outro lado em frente", dentro(comJanela, pm(3, 0)) && !dentro(comJanela, pm(3, 3)));
ok("olho fora da cena não vê nada", poligonoVisivel(pm(30, 0), [], caixa).length === 0);

// ── frestas
const canto = [parede("a", [[0, 0], [5, 0]]), parede("b", [[5.3, 0], [5.3, 5]])];
const fr = acharFrestas(canto);
ok("pontas a 0,3 m viram uma fresta", fr.length === 1, String(fr.length));
ok("a fresta mede 0,3 m", Math.abs((fr[0]?.distanciaM ?? 0) - 0.3) < 1e-6);
ok("pontas encostadas não são fresta", acharFrestas([parede("a", [[0, 0], [5, 0]]), parede("b", [[5, 0], [5, 5]])]).length === 0);
ok("vão largo não é fresta", acharFrestas([parede("a", [[0, 0], [5, 0]]), parede("b", [[5 + FRESTA_MAX_M + 0.2, 0], [6, 5]])]).length === 0);
const t = acharFrestas([parede("a", [[0, 0], [10, 0]]), parede("b", [[4, 0.2], [4, 5]])]);
ok("ponta perto do meio de outra parede é fresta", t.length === 1 && t[0].alvo.tipo === "meio", JSON.stringify(t[0]?.alvo));
ok("junção em T encostada não é fresta", acharFrestas([parede("a", [[0, 0], [10, 0]]), parede("b", [[4, 0], [4, 5]])]).length === 0);
ok("sala fechada não tem fresta", acharFrestas([parede("s", [[0, 0], [4, 0], [4, 3], [0, 3], [0, 0]])]).length === 0);
const quase = acharFrestas([parede("s", [[0, 0], [4, 0], [4, 3], [0, 3], [0, 0.2]])]);
ok("sala que quase fecha tem uma fresta", quase.length === 1, String(quase.length));

// ── Unir: a ponta solta vai até o alvo e a fresta some
const f0 = fr[0];
const dona = canto.find((w) => w.id === f0.paredeId)!;
const unida = canto.map((w) => (w.id === dona.id ? { ...w, pontos: unirFresta(w, f0) } : w));
ok("depois de unir, sem frestas", acharFrestas(unida).length === 0);
const ts = t[0];
const unidaT = [parede("a", [[0, 0], [10, 0]]), parede("b", [[4, 0.2], [4, 5]])].map((w) => (w.id === ts.paredeId ? { ...w, pontos: unirFresta(w, ts) } : w));
ok("unir no meio gruda a ponta na parede", acharFrestas(unidaT).length === 0);
ok("unir não muda o número de pontos", unirFresta(dona, f0).length === dona.pontos.length);

// ── quem vê quem: fontes sempre se veem; parede esconde; porta aberta revela
const ana = { id: "ana", centro: pm(-3, 0) };
const guarda = { id: "guarda", centro: pm(3, 0) };
const bruno = { id: "bruno", centro: pm(-3, 3) };
const fechado = segmentosQueTapam([muro], [abertura("m", "porta", "fechada", 0.5, 2)]);
const aberto = segmentosQueTapam([muro], [abertura("m", "porta", "aberta", 0.5, 2)]);
const v1 = alvosVistos([ana], [ana, guarda, bruno], fechado);
ok("a fonte se vê", v1.has("ana"));
ok("aliado do mesmo lado aparece", v1.has("bruno"));
ok("atrás da porta fechada some", !v1.has("guarda"));
ok("porta aberta revela", alvosVistos([ana], [ana, guarda], aberto).has("guarda"));
ok("sem fonte, ninguém aparece", alvosVistos([], [ana, guarda], fechado).size === 0);
ok("duas fontes somam a vista", alvosVistos([ana, { id: "x", centro: pm(5, 0) }], [guarda], fechado).has("guarda"));
ok("dentroDoPoligono num quadrado", dentroDoPoligono({ x: 1, y: 1 }, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }]));

// ── área explorada: células cujo centro a fonte vê
const grade = celulasDaCena(20, 20);
ok("a grade da cena tem largura × altura células", grade.length === 400);
ok("a linha 3 começa recuada como no mapa", grade[60].q === -1 && grade[60].r === 3, JSON.stringify(grade[60]));
const caixaGrade = caixaDasCelulas(grade);
const centro = (q: number, r: number) => paraMundo({ q, r });
const semParede = celulasVistas([centro(5, 5)], grade, [], caixaGrade);
ok("sem parede, vê a cena toda", semParede.length === 400, String(semParede.length));
// Parede vertical em x = √3·9 (entre as colunas), de ponta a ponta da cena.
const corte = segmentosQueTapam([{ id: "c", sceneId: "s", tipo: "parede", bloqueiaMovimento: true, revision: 1,
  pontos: [{ q: 9 + 3, r: -6 }, { q: 9 - 14, r: 28 }] }]);
const ladoEsq = celulasVistas([centro(3, 4)], grade, corte, caixaGrade);
const xDe = (k: string) => { const [q, r] = k.split(",").map(Number); return paraMundo({ q, r }).x; };
ok("com parede, só um lado entra no explorado", ladoEsq.length > 0 && ladoEsq.every((k) => xDe(k) < 9 * M), String(ladoEsq.length));
ok("a célula da própria fonte entra", ladoEsq.includes("3,4"));
ok("sem fonte, nada entra", celulasVistas([], grade, corte, caixaGrade).length === 0);

// ── portas no jogo: meio da porta e quem a vê
const muroPorta: ParedeCena = { id: "mp", sceneId: "s", tipo: "parede", bloqueiaMovimento: true, revision: 1,
  pontos: [{ q: 9, r: 0 }, { q: 5, r: 8 }] };
const porta = (estado: AberturaParede["estado"]): AberturaParede =>
  ({ id: "p1", sceneId: "s", paredeId: "mp", tipo: "porta", segmento: 0, t: 0.5, larguraM: 1.5, estado, revision: 1 });
const janelaNoMuro: AberturaParede = { id: "j1", sceneId: "s", paredeId: "mp", tipo: "janela", segmento: 0, t: 0.2, larguraM: 1, estado: null, revision: 1 };
const noMapa = portasNoMapa([muroPorta], [porta("fechada"), janelaNoMuro]);
{
  const c = noMapa[0].centro, a1 = { q: c.q + 2.49, r: c.r }, a2 = { q: c.q + 2.51, r: c.r };
  ok("porta ao alcance até 2,5 m do meio dela", portaAoAlcance(noMapa[0], [a1]) && !portaAoAlcance(noMapa[0], [a2]));
  ok("basta um token perto; sem token, não alcança", portaAoAlcance(noMapa[0], [a2, a1]) && !portaAoAlcance(noMapa[0], []));
}
ok("só porta ganha ícone, janela não", noMapa.length === 1 && noMapa[0].abertura.id === "p1");
ok("o meio da porta fica no meio do trecho", Math.abs(noMapa[0].centro.q - 7) < 1e-6 && Math.abs(noMapa[0].centro.r - 4) < 1e-6,
  JSON.stringify(noMapa[0].centro));
const tapaPorta = segmentosQueTapam([muroPorta], [porta("fechada")]);
ok("quem está de um lado vê a porta fechada", portasVistas([paraMundo({ q: 3, r: 4 })], noMapa, tapaPorta).length === 1);
ok("quem está longe atrás de outra parede não vê",
  portasVistas([paraMundo({ q: 3, r: 4 })], noMapa, [...tapaPorta, { a: paraMundo({ q: 5, r: 0 }), b: paraMundo({ q: 3, r: 8 }) }]).length === 0);
ok("porta já explorada aparece mesmo sem ninguém ver",
  portasVistas([], noMapa, tapaPorta, new Set(["7,4", "6,4", "8,4"])).length === 1);

console.log(`\n${passou} ok, ${falhou} falha(s)`);
if (falhou) process.exit(1);
