/**
 * Testes PUROS da rota de movimento por RASTRO DO CURSOR —
 * `_dominio/arrastoToken.ts`.
 *
 * A garantia central: a rota é exatamente por onde o ponteiro passou.
 * Nada de pathfinding, nada de reotimização — o que muda a trilha é o
 * gesto, e só o gesto. Voltar por cima do caminho corta o excedente
 * (sem laço, sem custo dobrado). Criaturas podem ser atravessadas
 * pagando o dobro; só não dá pra parar em cima.
 *
 * Uso: npx tsx tests/unit/test-vtt-arrasto-token.ts
 */

import { type Hex, hexDistancia, hexIguais, hexKey } from "../../src/app/mesas/[campaignId]/vtt/_mapa/hex";
import { type MapaTerreno, type TipoTerreno, custoDeEntrada, terrenoComCriaturas } from "../../src/app/mesas/[campaignId]/vtt/_dominio/movimento";
import { pegadaPadrao } from "../../src/app/mesas/[campaignId]/vtt/_dominio/pegada";
import {
  type ContextoArrasto, type EstadoArrasto,
  adicionarWaypoint, arrastoDoAcompanhante, iniciarArrastoToken, moverDestino, posicaoVisual,
  recuarAtePosicaoLivre, removerUltimoWaypoint, rotaDoEstadoArrasto, rotaExibida, semMovimento,
} from "../../src/app/mesas/[campaignId]/vtt/_dominio/arrastoToken";

let passou = 0;
let falhou = 0;
function ok(criterio: string, cond: boolean, detalhe: string) {
  if (cond) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}

const h = (q: number, r: number): Hex => ({ q, r });
function terreno(pares: [Hex, TipoTerreno][]): MapaTerreno {
  return new Map(pares.map(([c, t]) => [hexKey(c), t]));
}
const VAZIO: MapaTerreno = new Map();
const L = 30, A = 30;

function ctx(terrenoT: MapaTerreno = VAZIO, ocupados: ReadonlySet<string> = new Set()): ContextoArrasto {
  return { terreno: terrenoT, ocupados, largura: L, altura: A };
}
function arrastar(origem: Hex, sequencia: Hex[], c: ContextoArrasto = ctx()): EstadoArrasto {
  let a = iniciarArrastoToken("t1", origem);
  for (const hex of sequencia) a = moverDestino(a, hex, c);
  return a;
}
function caminho(hexes: readonly Hex[]): string {
  return hexes.map((c) => `${c.q},${c.r}`).join(" ");
}
/** Toda trilha válida é adjacente passo a passo — nunca um salto. */
function adjacentePassoAPasso(hexes: readonly Hex[]): boolean {
  for (let i = 1; i < hexes.length; i++) if (hexDistancia(hexes[i - 1], hexes[i]) !== 1) return false;
  return true;
}
function temRepetida(hexes: readonly Hex[]): boolean {
  return new Set(hexes.map(hexKey)).size !== hexes.length;
}

// ══════════════════════════════════════════════════════════════════
// A. A rota segue o cursor — nunca uma previsão
// ══════════════════════════════════════════════════════════════════

// ── 1: caminho reto célula a célula ────────────────────────────────
{
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0)]);
  ok("1 (trilha reta é exatamente o que o cursor percorreu)",
    caminho(rotaExibida(a)) === "0,0 1,0 2,0 3,0", caminho(rotaExibida(a)));
}

// ── 2: desvio DELIBERADO é respeitado, não "corrigido" ─────────────
// Um pathfinder ligaria (0,0)→(2,2) pela reta; o rastro tem que
// manter a volta que a mão fez.
{
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(2, 1), h(2, 2)]);
  const r = rotaExibida(a);
  const passouPor20 = r.some((c) => hexIguais(c, h(2, 0)));
  ok("2 (o desvio da mão é preservado — nada 'otimiza' a rota)",
    passouPor20 && r.length === 5, caminho(r));
}

// ── 3: trilha é sempre adjacente e sem repetição ───────────────────
{
  const a = arrastar(h(0, 0), [h(3, 0), h(3, 3), h(0, 3)]);
  ok("3 (trilha adjacente passo a passo, sem células repetidas)",
    adjacentePassoAPasso(rotaExibida(a)) && !temRepetida(rotaExibida(a)), caminho(rotaExibida(a)));
}

// ══════════════════════════════════════════════════════════════════
// B. Interpolação (mouse rápido pulando células)
// ══════════════════════════════════════════════════════════════════

// ── 4: um salto grande vira trilha contígua ────────────────────────
{
  const a = arrastar(h(0, 0), [h(6, 0)]); // um único evento, 6 células de distância
  const r = rotaExibida(a);
  ok("4 (salto de 6 células interpola as intermediárias — sem buraco)",
    r.length === 7 && adjacentePassoAPasso(r) && hexIguais(r[6], h(6, 0)), caminho(r));
}

// ── 5: salto na diagonal também fica contíguo ──────────────────────
{
  const a = arrastar(h(0, 0), [h(4, 4)]);
  const r = rotaExibida(a);
  ok("5 (salto diagonal interpola e chega no destino)",
    adjacentePassoAPasso(r) && hexIguais(r[r.length - 1], h(4, 4)) && r.length === hexDistancia(h(0, 0), h(4, 4)) + 1,
    caminho(r));
}

// ── 6: vários saltos seguidos continuam contíguos ──────────────────
{
  const a = arrastar(h(0, 0), [h(5, 0), h(5, 5), h(0, 5)]);
  ok("6 (rajada de saltos mantém a trilha inteira contígua)",
    adjacentePassoAPasso(rotaExibida(a)), `${rotaExibida(a).length} células`);
}

// ── 7: salto sobre tokens atravessa e segue contíguo ───────────────
{
  const ocupados = new Set([hexKey(h(3, 0)), hexKey(h(2, 1)), hexKey(h(3, 1))]);
  const a = arrastar(h(0, 0), [h(6, 0)], ctx(VAZIO, ocupados));
  const r = rotaExibida(a);
  ok("7 (salto sobre token alheio atravessa, com a ponta livre)",
    adjacentePassoAPasso(r) && a.destinoAlcancavel && hexIguais(r[r.length - 1], h(6, 0)), caminho(r));
}

// ══════════════════════════════════════════════════════════════════
// C. Voltar pelo caminho — simplificação previsível
// ══════════════════════════════════════════════════════════════════

// ── 8: voltar uma célula encolhe a trilha ──────────────────────────
{
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0), h(2, 0)]);
  ok("8 (voltar uma célula corta o excedente)",
    caminho(rotaExibida(a)) === "0,0 1,0 2,0", caminho(rotaExibida(a)));
}

// ── 9: voltar até a origem zera a trilha ───────────────────────────
{
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0), h(0, 0)]);
  ok("9 (voltar até a origem desfaz o movimento inteiro)",
    rotaExibida(a).length === 1 && semMovimento(a), caminho(rotaExibida(a)));
}

// ── 10: ida e volta NÃO cobra custo dobrado ────────────────────────
// A garantia central contra "loop acidental": refazer o caminho de
// volta desfaz, em vez de acumular ida+volta.
{
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0), h(2, 0), h(1, 0)]);
  const rota = rotaDoEstadoArrasto(a, VAZIO);
  ok("10 (ida-e-volta não acumula custo — a trilha encolheu)",
    rota.distanciaTotal === 1 && rota.custoTotal === custoDeEntrada(VAZIO, h(1, 0)),
    `dist=${rota.distanciaTotal} custo=${rota.custoTotal} trilha=${caminho(rotaExibida(a))}`);
}

// ── 11: um laço fechado não fica registrado como laço ──────────────
// Sai, dá a volta e retorna a uma célula já visitada: a trilha corta
// no ponto de reencontro em vez de guardar o círculo inteiro.
{
  const a = arrastar(h(0, 0), [h(1, 0), h(1, 1), h(0, 2), h(0, 1), h(0, 0)]);
  ok("11 (laço que reencontra o caminho não vira loop na rota)",
    !temRepetida(rotaExibida(a)) && rotaExibida(a).length === 1, caminho(rotaExibida(a)));
}

// ── 12: zigue-zague de tremor se dissolve ao refazer o percurso ────
{
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(1, 0), h(2, 0), h(3, 0)]);
  ok("12 (tremor sobre o próprio caminho não infla a rota)",
    caminho(rotaExibida(a)) === "0,0 1,0 2,0 3,0", caminho(rotaExibida(a)));
}

// ── 13: avançar de novo depois de cortar refaz a trilha ────────────
{
  const a = arrastar(h(0, 0), [h(3, 0), h(1, 0), h(1, 1), h(1, 2)]);
  const r = rotaExibida(a);
  ok("13 (depois de voltar, a trilha cresce pelo caminho NOVO)",
    adjacentePassoAPasso(r) && hexIguais(r[r.length - 1], h(1, 2)) && !r.some((c) => hexIguais(c, h(3, 0))),
    caminho(r));
}

// ══════════════════════════════════════════════════════════════════
// D. Colisão, limites do mapa e pegada multicelular
// ══════════════════════════════════════════════════════════════════

// ── 14: parar em cima de outro token não vale ──────────────────────
{
  const ocupados = new Set([hexKey(h(2, 0))]);
  const c = ctx(VAZIO, ocupados);
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0)], c);
  const solto = recuarAtePosicaoLivre(a, c);
  ok("14 (com a ponta ocupada, soltar para na última célula livre)",
    !a.destinoAlcancavel && caminho(rotaExibida(solto)) === "0,0 1,0" && solto.destinoAlcancavel,
    `${caminho(rotaExibida(a))} -> ${caminho(rotaExibida(solto))}`);
}

// ── 15: passar por cima é permitido e custa o dobro ────────────────
{
  const ocupados = new Set([hexKey(h(2, 0))]);
  const c = ctx(VAZIO, ocupados);
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0)], c);
  const rota = rotaDoEstadoArrasto(a, terrenoComCriaturas(VAZIO, ocupados));
  ok("15 (atravessar criatura chega do outro lado com custo de terreno difícil)",
    a.destinoAlcancavel && recuarAtePosicaoLivre(a, c) === a && rota.distanciaTotal === 3 && rota.custoTotal === 4,
    `dist=${rota.distanciaTotal} custo=${rota.custoTotal}`);
}

// ── 16: a borda do mapa NÃO barra ──────────────────────────────────
// Regra mudada de propósito (ver `posicaoDoGrupoValida`): o vazio em
// volta da grade é área de trabalho, e a mesa usa isso. O que barra é
// colisão, e só.
{
  const a = arrastar(h(0, 0), [h(-1, 0), h(-2, 0)]);
  ok("16 (atravessar a borda é permitido)",
    caminho(rotaExibida(a)) === "0,0 -1,0 -2,0" && a.destinoAlcancavel, caminho(rotaExibida(a)));
}

// ── 17: pegada multicelular valida a PEGADA INTEIRA, não a âncora ──
// Token grande (7 células): um token alheio sob uma célula secundária
// já impede PARAR ali.
{
  const grande = pegadaPadrao("grande");
  const ocupados = new Set([hexKey(h(3, 1))]);
  const c: ContextoArrasto = { terreno: VAZIO, ocupados, largura: L, altura: A, pegada: grande };
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0)], c);
  const solto = recuarAtePosicaoLivre(a, c);
  ok("17 (pegada grande não para com célula SECUNDÁRIA sobre outro token)",
    !a.destinoAlcancavel && !rotaExibida(solto).some((x) => hexIguais(x, h(3, 0))), caminho(rotaExibida(solto)));
}

// ── 18: terreno bloqueado NÃO barra (regra consultiva) ─────────────
{
  const t = terreno([[h(2, 0), "bloqueado"]]);
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0)], ctx(t));
  ok("18 (terreno bloqueado é atravessável — vira aviso, não barreira)",
    rotaExibida(a).length === 4 && a.destinoAlcancavel && a.celulasBloqueadas.length === 1,
    `trilha=${caminho(rotaExibida(a))} bloqueadas=${caminho(a.celulasBloqueadas)}`);
}

// ── 19: aviso de bloqueio some quando a trilha recua pra fora dele ─
{
  const t = terreno([[h(2, 0), "bloqueado"]]);
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0), h(1, 0)], ctx(t));
  ok("19 (recuar pra fora do bloqueio limpa o aviso — nunca fica fantasma)",
    a.celulasBloqueadas.length === 0 && a.passosBloqueados.every((p) => !p),
    `bloqueadas=${a.celulasBloqueadas.length}`);
}

// ── 20: terreno difícil cobra custo maior, sem barrar ──────────────
{
  const t = terreno([[h(1, 0), "dificil"], [h(2, 0), "dificil"]]);
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0)], ctx(t));
  const rota = rotaDoEstadoArrasto(a, t);
  ok("20 (terreno difícil sobe o custo mas não impede)",
    rota.distanciaTotal === 2 && rota.custoTotal === custoDeEntrada(t, h(1, 0)) + custoDeEntrada(t, h(2, 0)),
    `dist=${rota.distanciaTotal} custo=${rota.custoTotal}`);
}

// ══════════════════════════════════════════════════════════════════
// E. Posição visual e confirmação
// ══════════════════════════════════════════════════════════════════

// ── 21: só uma criatura no caminho inteiro → soltar não move ──────
{
  const ocupados = new Set([hexKey(h(1, 0))]);
  const c = ctx(VAZIO, ocupados);
  const a = arrastar(h(0, 0), [h(1, 0)], c);
  ok("21 (soltar sobre a criatura vizinha não é movimento)",
    hexIguais(posicaoVisual(a), h(1, 0)) && semMovimento(recuarAtePosicaoLivre(a, c)),
    caminho(rotaExibida(a)));
}

// ── 22: a rota confirmada é EXATAMENTE a trilha exibida ────────────
{
  const a = arrastar(h(0, 0), [h(1, 0), h(1, 1), h(2, 1)]);
  const rota = rotaDoEstadoArrasto(a, VAZIO);
  ok("22 (o que é enviado é exatamente o que estava desenhado)",
    caminho(rota.pontos) === caminho(rotaExibida(a)), caminho(rota.pontos));
}

// ── 23: cursor parado no mesmo hex é no-op (mesma referência) ──────
{
  let a = arrastar(h(0, 0), [h(1, 0)]);
  const antes = a;
  a = moverDestino(a, h(1, 0), ctx());
  ok("23 (mover dentro do mesmo hex não gera estado novo)", a === antes, "mesma ref");
}

// ══════════════════════════════════════════════════════════════════
// F. Marcos (Q / Backspace) e cancelamento
// ══════════════════════════════════════════════════════════════════

// ── 24: Q marca a ponta da trilha ──────────────────────────────────
{
  let a = arrastar(h(0, 0), [h(1, 0), h(2, 0)]);
  a = adicionarWaypoint(a);
  ok("24 (Q fixa a ponta atual como marco)",
    a.waypoints.length === 1 && hexIguais(a.waypoints[0], h(2, 0)), caminho(a.waypoints));
}

// ── 25: Q não duplica o mesmo marco nem marca a origem ─────────────
{
  let a = iniciarArrastoToken("t1", h(0, 0));
  const naOrigem = adicionarWaypoint(a);
  a = arrastar(h(0, 0), [h(1, 0)]);
  const primeiro = adicionarWaypoint(a);
  const repetido = adicionarWaypoint(primeiro);
  ok("25 (Q na origem e Q repetido são no-op)",
    naOrigem.waypoints.length === 0 && repetido === primeiro, "mesma ref nos dois");
}

// ── 26: Backspace remove só o último marco, sem cortar a trilha ────
{
  let a = arrastar(h(0, 0), [h(1, 0)]);
  a = adicionarWaypoint(a);
  a = moverDestino(a, h(2, 0), ctx());
  a = adicionarWaypoint(a);
  const trilhaAntes = caminho(rotaExibida(a));
  const depois = removerUltimoWaypoint(a);
  ok("26 (Backspace tira o marco e deixa a trilha intacta)",
    depois.waypoints.length === 1 && caminho(rotaExibida(depois)) === trilhaAntes,
    `marcos=${depois.waypoints.length} trilha=${caminho(rotaExibida(depois))}`);
}

// ── 27: marco além do corte gestual é descartado ───────────────────
{
  let a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(3, 0)]);
  a = adicionarWaypoint(a);            // marco em (3,0)
  a = moverDestino(a, h(1, 0), ctx()); // volta — corta (2,0) e (3,0)
  ok("27 (marco que ficou fora da trilha some junto)",
    a.waypoints.length === 0 && caminho(rotaExibida(a)) === "0,0 1,0",
    `marcos=${a.waypoints.length} trilha=${caminho(rotaExibida(a))}`);
}

// ── 28: voltar à origem apaga TAMBÉM os marcos ─────────────────────
// Um marco vive na trilha; desfazendo a trilha inteira ele não pode
// sobreviver órfão e transformar um gesto anulado em "movimento" — o
// resultado tem que ser indistinguível de nunca ter arrastado.
{
  let a = arrastar(h(0, 0), [h(1, 0), h(2, 0)]);
  a = adicionarWaypoint(a);
  const comMarco = a.waypoints.length === 1;
  a = moverDestino(a, h(0, 0), ctx());
  ok("28 (voltar à origem limpa a trilha E os marcos — gesto anulado de verdade)",
    comMarco && a.waypoints.length === 0 && semMovimento(a),
    `marcos ${comMarco ? 1 : 0}→${a.waypoints.length}, semMovimento=${semMovimento(a)}`);
}

// ── 29: cancelamento — a origem nunca é perdida ────────────────────
// `Esc` no componente descarta o estado inteiro; o domínio garante que
// a origem está sempre disponível pra restaurar a posição.
{
  const a = arrastar(h(0, 0), [h(3, 0), h(3, 3)]);
  ok("29 (origem preservada durante todo o gesto — base do Esc)",
    hexIguais(a.origem, h(0, 0)) && hexIguais(rotaExibida(a)[0], h(0, 0)), caminho([a.origem]));
}

// ── 30: gesto que nunca saiu da origem não persiste nada ───────────
{
  const a = iniciarArrastoToken("t1", h(4, 4));
  ok("30 (clique sem arrasto é no-op — nada a gravar)",
    semMovimento(a) && rotaDoEstadoArrasto(a, VAZIO).distanciaTotal === 0, "sem movimento");
}

// ── 31: token FORA da grade volta pra dentro ──────────────────────
// Cena encolhida deixa o token na faixa removida; ele precisa poder
// voltar. (Antes, o primeiro passo já era ilegal e ele ficava preso.)
{
  const a = arrastar(h(0, -3), [h(0, -2), h(0, -1), h(0, 0)]);
  ok("31 (quem está fora da grade entra)",
    caminho(rotaExibida(a)) === "0,-3 0,-2 0,-1 0,0" && a.destinoAlcancavel,
    caminho(rotaExibida(a)));
}

// ── 32: e também SAI — a borda não limita onde um token pode estar ─
// O vazio em volta da grade é área de trabalho (fila de reforços,
// inimigos que ainda não entraram). Sair pra lá é tão legítimo quanto
// voltar de lá.
{
  const a = arrastar(h(0, 0), [h(0, -1), h(0, -2)]);
  ok("32 (sair da grade é permitido)",
    caminho(rotaExibida(a)) === "0,0 0,-1 0,-2" && a.destinoAlcancavel,
    caminho(rotaExibida(a)));
}

// ── 33: fora da grade, outro token ainda impede parar ─────────────
{
  const ocupados = new Set([hexKey(h(0, -2))]);
  const a = arrastar(h(0, -3), [h(0, -2)], ctx(VAZIO, ocupados));
  ok("33 (parar em cima de token vale como recusa fora da grade também)",
    !a.destinoAlcancavel, `${caminho(rotaExibida(a))} alcancavel=${a.destinoAlcancavel}`);
}

// ── 34: o grupo inteiro pode sair junto ───────────────────────────
{
  const grupo = [{ deslocamento: h(0, 1), pegada: pegadaPadrao("medio") }];
  const a = arrastar(h(0, 0), [h(0, -1)], { ...ctx(), grupo });
  ok("34 (formação inteira atravessa a borda sem se desfazer)",
    caminho(rotaExibida(a)) === "0,0 0,-1" && a.destinoAlcancavel,
    caminho(rotaExibida(a)));
}

// ── 35: o grupo anda como bloco — a trilha do acompanhante é a do
// líder transladada, célula a célula ────────────────────────────────
{
  const a = arrastar(h(0, 0), [h(1, 0), h(2, 0), h(2, 1)]);
  const seguidor = arrastoDoAcompanhante(a, "t2", h(0, 2));
  ok("35 (acompanhante percorre a MESMA forma, deslocada)",
    caminho(rotaExibida(seguidor)) === "0,2 1,2 2,2 2,3" && seguidor.tokenId === "t2",
    caminho(rotaExibida(seguidor)));
}

// ── 37: acompanhante sem onde parar segura o grupo ────────────────
{
  const grupo = [{ deslocamento: h(0, 1), pegada: pegadaPadrao("medio") }];
  const ocupados = new Set([hexKey(h(1, 1))]);
  const c = { ...ctx(VAZIO, ocupados), grupo };
  const a = arrastar(h(0, 0), [h(1, 0)], c);
  ok("37 (acompanhante sobre token impede o grupo de parar ali)",
    !a.destinoAlcancavel && semMovimento(recuarAtePosicaoLivre(a, c)),
    `${caminho(rotaExibida(a))} alcancavel=${a.destinoAlcancavel}`);
}

// ── 38: grupo livre anda igual a um token sozinho ─────────────────
{
  const grupo = [{ deslocamento: h(0, 1), pegada: pegadaPadrao("medio") }];
  const a = arrastar(h(5, 5), [h(6, 5), h(7, 5)], { ...ctx(), grupo });
  ok("38 (sem obstáculo, o grupo não muda nada da trilha)",
    caminho(rotaExibida(a)) === "5,5 6,5 7,5" && a.destinoAlcancavel,
    caminho(rotaExibida(a)));
}

console.log(`\n${passou} ok, ${falhou} falha(s).`);
process.exit(falhou > 0 ? 1 : 0);
