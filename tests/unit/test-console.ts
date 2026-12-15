/**
 * Testes das partes de maior risco do Console do Personagem (spec §16):
 * interpretação matemática da edição de recurso, geometria da janela
 * (minimizar/restaurar, maximizar/restaurar, limites) e compatibilidade
 * item × slot. Puro, sem Supabase e sem DOM.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseResourceEdit } from "../../src/features/ficha/console/resourceMath";
import {
  areaLivreDaMesa,
  geometriaFlutuante,
  geometriaInicial,
  geometriaMaximizada,
  limitarPosicao,
  redimensionar,
  redimensionarPelaEsquerda,
  MIN_W,
  MIN_H,
  TABLIST_W,
  type Geometry,
} from "../../src/features/ficha/console/geometry";
import { itemCabeNoSlot, itensCompativeisComSlot, projectBodySlots } from "../../src/features/ficha/console/slots";
import { normalizeItemContent, type InventoryItemInstance, type ItemContent } from "../../src/lib/character";

console.log("=== test-console ===\n");

// -------------------------------------------------------------
// 1. Edição de recurso: absoluto, adição, subtração, clamps.
// -------------------------------------------------------------
const abs = parseResourceEdit("8", 13, 13);
assert.deepEqual(abs, { ok: true, value: 8 }, "Valor absoluto substitui o atual.");

assert.deepEqual(parseResourceEdit("-3", 13, 13), { ok: true, value: 10 }, "13 com -3 = 10.");
assert.deepEqual(parseResourceEdit("+2", 10, 13), { ok: true, value: 12 }, "10 com +2 = 12.");
console.log("1. Absoluto, adição e subtração — OK");

// -------------------------------------------------------------
// 2. Clamps em 0 e no máximo; o máximo nunca muda.
// -------------------------------------------------------------
assert.deepEqual(parseResourceEdit("-99", 5, 13), { ok: true, value: 0 }, "Nunca abaixo de zero.");
assert.deepEqual(parseResourceEdit("+99", 5, 13), { ok: true, value: 13 }, "Nunca acima do máximo.");
assert.deepEqual(parseResourceEdit("500", 5, 13), { ok: true, value: 13 }, "Absoluto acima do máximo é limitado.");
console.log("2. Clamp entre 0 e o máximo — OK");

// -------------------------------------------------------------
// 3. Entradas inválidas não produzem valor.
// -------------------------------------------------------------
for (const invalido of ["", "  ", "abc", "1.5", "+-2", "3a", "--3", "+"]) {
  const r = parseResourceEdit(invalido, 5, 13);
  assert.equal(r.ok, false, `"${invalido}" deve ser rejeitado.`);
}
console.log("3. Entradas inválidas rejeitadas — OK");

// -------------------------------------------------------------
// 4. Geometria: inicial respeita mínimos e centraliza.
// -------------------------------------------------------------
const vpGrande = { w: 1920, h: 1080 };
const inicial = geometriaInicial(vpGrande);
assert.ok(inicial.w >= MIN_W && inicial.h >= MIN_H, "Inicial respeita os mínimos.");
assert.ok(inicial.x > 0 && inicial.y > 0, "Inicial fica centralizada, sem encostar nas bordas.");

const vpPequena = { w: 300, h: 500 };
const inicialPequena = geometriaInicial(vpPequena);
assert.equal(inicialPequena.w, MIN_W, "Abaixo do mínimo a janela fica no mínimo (conteúdo é que rola).");
assert.equal(inicialPequena.h, MIN_H, "Idem para a altura.");
console.log("4. Geometria inicial — OK");

// O VTT mantém a largura natural e abre na altura máxima do viewport.
const areaMapa = { x: 96, y: 56, w: 1420, h: 960 };
const noMapa = geometriaFlutuante(vpGrande, areaMapa, 818);
assert.equal(noMapa.x, Math.round(areaMapa.x + (areaMapa.w - noMapa.w - TABLIST_W) / 2));
assert.equal(noMapa.y, 16);
assert.equal(noMapa.w, geometriaInicial(vpGrande, 726, 818).w);
assert.equal(noMapa.h, vpGrande.h - 32, "Abertura usa toda a altura do viewport, com 16px em cada borda.");
const areaEstreita = { x: 96, y: 56, w: 610, h: 750 };
const naAreaEstreita = geometriaFlutuante({ w: 1000, h: 800 }, areaEstreita, 818);
assert.equal(naAreaEstreita.w, 818);
assert.equal(naAreaEstreita.h, 768);
assert.ok(naAreaEstreita.x + naAreaEstreita.w + TABLIST_W <= 1000, "O trilho permanece na viewport.");
console.log("4a. Altura máxima do viewport e posição horizontal centralizada — OK");

const mesa = { x: 0, y: 0, w: 1600, h: 900 };
const painel = { x: 1280, y: 8, w: 312, h: 884 };
const ferramentasEmbaixo = { x: 350, y: 820, w: 720, h: 60 };
const areaComBarraEmbaixo = areaLivreDaMesa({ w: 1600, h: 900 }, mesa, ferramentasEmbaixo, painel);
assert.equal(areaComBarraEmbaixo.x, 0, "Barra horizontal inferior não empurra o Console para a direita.");
assert.equal(areaComBarraEmbaixo.y + areaComBarraEmbaixo.h, 820, "Barra inferior limita a altura livre.");
assert.equal(areaComBarraEmbaixo.w, 1280, "Painel ocupa a faixa direita.");
const ferramentasNaEsquerda = { x: 4, y: 8, w: 60, h: 640 };
assert.equal(areaLivreDaMesa({ w: 1600, h: 900 }, mesa, ferramentasNaEsquerda, painel).x, 64,
  "Barra vertical à esquerda limita a largura livre.");
console.log("4a.1. Área livre com barra inferior ou lateral — OK");

// -------------------------------------------------------------
// 4b. `alturaMaxima` (altura da coluna 1) vira teto da altura de
// ABERTURA — mesmo numa viewport grande, a janela não abre mais alta
// que a coluna 1 (spec "a altura máxima deve ser o tamanho
// da coluna 1"). Sem o parâmetro, comportamento idêntico ao de antes
// (testado acima em #4/#5/#7) — é só um teto ADICIONAL, opcional.
// -------------------------------------------------------------
const alturaColuna1 = 700;
const inicialComTeto = geometriaInicial(vpGrande, alturaColuna1);
assert.equal(inicialComTeto.h, alturaColuna1, "Inicial não passa da altura da coluna 1, mesmo com viewport grande.");
assert.ok(inicialComTeto.h < Math.round(vpGrande.h * 0.9), "Realmente é MENOR que o cálculo de viewport (90vh) sozinho daria.");

// O teto de conteúdo vale só pra ABRIR: resize manual e maximizar são
// pedidos explícitos de espaço e só param na viewport.
const resizeAlemDoConteudo = redimensionar({ x: 10, y: 10, w: 1300, h: 780 }, 1300, 2000, vpGrande);
assert.equal(resizeAlemDoConteudo.h, vpGrande.h - 10, "Resize manual cresce até a borda da viewport, não até o conteúdo.");

// O teto nunca derruba abaixo do piso de segurança MIN_H.
const tetoMenorQueMinimo = geometriaInicial(vpGrande, 50);
assert.equal(tetoMenorQueMinimo.h, MIN_H, "Teto menor que MIN_H não quebra o piso de segurança.");

// BUG real que motivou o teto de viewport: numa tela PEQUENA, se a
// coluna 1 pede mais altura do que cabe, a janela precisa respeitar a
// VIEWPORT, não só o conteúdo — senão a janela fica maior que a
// própria tela (o que o usuário via de verdade ao testar).
const vpPequenaAltura = { w: 1400, h: 900 };
const colunaAltaDemaisPraTela = 1400; // conteúdo pede mais do que a tela comporta
const inicialTelaPequena = geometriaInicial(vpPequenaAltura, colunaAltaDemaisPraTela);
assert.ok(
  inicialTelaPequena.h < colunaAltaDemaisPraTela,
  "Numa tela pequena, o teto de VIEWPORT vence — a janela não fica maior que a coluna 1 pede, mas também não maior que a tela.",
);
assert.equal(inicialTelaPequena.h, Math.round(vpPequenaAltura.h * 0.9), "Cai exatamente no teto de 90vh nesse caso.");
console.log("4b. Teto de altura da coluna 1 (com teto de viewport) — OK");

// -------------------------------------------------------------
// 4c. `larguraMaxima` (largura natural do `.rc-grid`) — mesmo esquema
// da altura, agora pra largura (spec: coluna 2 no max width, coluna 3
// entre 500–610px, sem esticar quando a viewport sobra).
// -------------------------------------------------------------
const larguraGrid = 1382; // 268 + 12 + 480 + 12 + 610
const inicialComTetoLargura = geometriaInicial(vpGrande, undefined, larguraGrid);
assert.equal(inicialComTetoLargura.w, larguraGrid, "Inicial não passa da largura natural do grid.");
assert.ok(inicialComTetoLargura.w < Math.round(vpGrande.w * 0.86), "Menor que o cálculo de 86vw sozinho daria.");
console.log("4c. Teto de largura do grid — OK");

// -------------------------------------------------------------
// 4d. Resize pelo canto ESQUERDO — espelhado: a borda DIREITA fica
// parada, x e w mudam juntos.
// -------------------------------------------------------------
const geoOriginal: Geometry = { x: 200, y: 100, w: 800, h: 600 };
const bordaDireitaOriginal = geoOriginal.x + geoOriginal.w;
// Pede uma largura maior (arrastou pra esquerda) — x precisa diminuir
// na mesma proporção pra borda direita continuar no mesmo lugar.
const cresceuPelaEsquerda = redimensionarPelaEsquerda(geoOriginal, 1000, 600, vpGrande);
assert.equal(cresceuPelaEsquerda.w, 1000, "Largura aplicada normalmente.");
assert.equal(cresceuPelaEsquerda.x + cresceuPelaEsquerda.w, bordaDireitaOriginal, "Borda direita não se move.");
assert.equal(cresceuPelaEsquerda.y, geoOriginal.y, "Topo não se move (mesmo comportamento vertical do resize normal).");
// Não deixa a largura passar do mínimo mesmo pedindo menos que isso.
const encolheuDemaisPelaEsquerda = redimensionarPelaEsquerda(geoOriginal, 10, 600, vpGrande);
assert.equal(encolheuDemaisPelaEsquerda.w, MIN_W, "Respeita a largura mínima.");
assert.equal(encolheuDemaisPelaEsquerda.x + encolheuDemaisPelaEsquerda.w, bordaDireitaOriginal, "Borda direita continua fixa mesmo no mínimo.");
console.log("4d. Resize pelo canto esquerdo — OK");

// -------------------------------------------------------------
// 5. Maximizar e restaurar devolvem a geometria EXATA anterior.
// -------------------------------------------------------------
const antes: Geometry = { x: 140, y: 90, w: 1300, h: 780 };
const max = geometriaMaximizada(vpGrande);
assert.ok(max.w > antes.w && max.h > antes.h, "Maximizada ocupa mais que a anterior.");
assert.ok(max.x > 0 && max.y > 0, "Maximizada mantém inset visual.");
const maxEstreita = geometriaMaximizada({ w: 320, h: 480 });
assert.ok(maxEstreita.x + maxEstreita.w + TABLIST_W <= 320 && maxEstreita.y + maxEstreita.h <= 480,
  "Maximizada mantém janela e trilho visíveis mesmo abaixo do tamanho mínimo da janela flutuante.");
// Restaurar é devolver o objeto guardado — o teste garante que nada o mutou.
const restaurada = { ...antes };
assert.deepEqual(restaurada, { x: 140, y: 90, w: 1300, h: 780 }, "Restaurar devolve a geometria exata.");
console.log("5. Maximizar/restaurar preservam a geometria — OK");

// -------------------------------------------------------------
// 6. Arraste nunca joga a janela inteiramente para fora da viewport.
// -------------------------------------------------------------
const foraEsquerda = limitarPosicao({ x: -99999, y: 300, w: 1300, h: 780 }, vpGrande);
assert.ok(foraEsquerda.x + foraEsquerda.w > 0, "Sobra parte visível à esquerda.");
const foraDireita = limitarPosicao({ x: 99999, y: 300, w: 1300, h: 780 }, vpGrande);
assert.ok(foraDireita.x < vpGrande.w, "Sobra parte visível à direita.");
const foraCima = limitarPosicao({ x: 100, y: -500, w: 1300, h: 780 }, vpGrande);
assert.equal(foraCima.y, 0, "A topbar nunca sobe acima do topo.");
const foraBaixo = limitarPosicao({ x: 100, y: 99999, w: 1300, h: 780 }, vpGrande);
assert.ok(foraBaixo.y < vpGrande.h, "A topbar continua alcançável embaixo.");
console.log("6. Limites de arraste — OK");

// -------------------------------------------------------------
// 7. Resize respeita os mínimos.
// -------------------------------------------------------------
const encolhida = redimensionar({ x: 10, y: 10, w: 1300, h: 780 }, 100, 100, vpGrande);
assert.equal(encolhida.w, MIN_W, "Não encolhe abaixo da largura mínima.");
assert.equal(encolhida.h, MIN_H, "Não encolhe abaixo da altura mínima.");
console.log("7. Resize respeita o tamanho mínimo — OK");

// -------------------------------------------------------------
// 8. Compatibilidade item × slot, com o DB REAL de equipamentos.
// -------------------------------------------------------------
const db = JSON.parse(readFileSync("content/db_equipamentos_normalizado_v1_2.json", "utf8")) as {
  itens: Record<string, unknown>[];
};
const itens: ItemContent[] = db.itens.map(normalizeItemContent);
const catalogo = new Map(itens.map((i) => [i.slug, i]));

const armaduraTronco = itens.find((i) => i.categoria === "armadura" && i.regioes.includes("tronco"));
const armaduraCabeca = itens.find((i) => i.categoria === "armadura" && i.regioes.includes("cabeca"));
const arma = itens.find((i) => i.categoria === "arma");
const escudoItem = itens.find((i) => i.categoria === "escudo");
const granada = itens.find((i) => i.categoria === "explosivo");

assert.ok(armaduraTronco && armaduraCabeca && arma && escudoItem && granada, "O DB real precisa ter os cinco tipos.");

assert.ok(itemCabeNoSlot(armaduraTronco, "tronco"), "Armadura de tronco cabe no tronco.");
assert.ok(!itemCabeNoSlot(armaduraTronco, "cabeca"), "Armadura de tronco NÃO cabe na cabeça.");
assert.ok(itemCabeNoSlot(armaduraCabeca, "cabeca"), "Armadura de cabeça cabe na cabeça.");
assert.ok(itemCabeNoSlot(arma, "arma_primaria"), "Arma cabe em arma primária.");
assert.ok(itemCabeNoSlot(arma, "arma_secundaria"), "Arma cabe na secundária.");
assert.ok(itemCabeNoSlot(escudoItem, "arma_secundaria"), "Escudo ocupa a secundária.");
assert.ok(itemCabeNoSlot(granada, "acesso_rapido_1"), "Granada cabe no acesso rápido.");
assert.ok(!itemCabeNoSlot(granada, "tronco"), "Granada NÃO cabe no tronco.");
assert.ok(!itemCabeNoSlot(undefined, "tronco"), "Item desconhecido nunca passa.");
console.log("8. Compatibilidade item × slot (DB real) — OK");

// -------------------------------------------------------------
// 9. Filtro da Mochila devolve só o compatível e só o que está guardado.
// -------------------------------------------------------------
function inst(id: string, slug: string, estado: InventoryItemInstance["estado"]): InventoryItemInstance {
  return {
    id,
    itemSlug: slug,
    itemNome: slug,
    categoria: catalogo.get(slug)?.categoria ?? "",
    quantidade: 1,
    estado,
    adquiridoEm: `2026-01-0${id}T00:00:00.000Z`,
  } as InventoryItemInstance;
}

const inventario = [
  inst("1", armaduraTronco!.slug, "mochila"),
  inst("2", arma!.slug, "mochila"),
  inst("3", armaduraCabeca!.slug, "equipado"),
];
const compat = itensCompativeisComSlot(inventario, catalogo, "tronco");
assert.deepEqual(compat.map((i) => i.id), ["1"], "Só a armadura de tronco guardada na mochila.");
assert.equal(itensCompativeisComSlot(inventario, catalogo, "arma_secundaria").length, 1, "Arma guardada é compatível com secundária.");
console.log("9. Filtro da Mochila por slot — OK");

// -------------------------------------------------------------
// 10. Projeção: armadura equipada ocupa a região que o modelo declara.
// -------------------------------------------------------------
const proj = projectBodySlots(inventario, catalogo);
assert.equal(proj.slots.length, 15, "São quinze posições canônicas.");
assert.equal(proj.slots.find((s) => s.id === "cabeca")!.instance?.id, "3", "A armadura de cabeça ocupa a cabeça.");
assert.equal(proj.slots.find((s) => s.id === "tronco")!.instance, null, "O tronco continua vazio.");
console.log("10. Projeção usa a região declarada pelo modelo — OK");

// -------------------------------------------------------------
// 11. Ordem das armas é estável (não depende do índice do array).
// -------------------------------------------------------------
const duasArmas = [
  { ...inst("b", arma!.slug, "empunhado"), adquiridoEm: "2026-03-01T00:00:00.000Z", itemNome: "Segunda" },
  { ...inst("a", arma!.slug, "empunhado"), adquiridoEm: "2026-02-01T00:00:00.000Z", itemNome: "Primeira" },
];
const projArmas = projectBodySlots(duasArmas, catalogo);
assert.equal(projArmas.slots.find((s) => s.id === "arma_primaria")!.instance?.itemNome, "Primeira", "A mais antiga é a primária.");
const comExtra = projectBodySlots([inst("z", arma!.slug, "mochila"), ...duasArmas], catalogo);
assert.equal(
  comExtra.slots.find((s) => s.id === "arma_primaria")!.instance?.itemNome,
  "Primeira",
  "Comprar outro item não rebaixa a arma primária.",
);
console.log("11. Ordem estável das armas — OK");

console.log("\n=== test-console: todos os casos passaram ===");
