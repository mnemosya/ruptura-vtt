/** Peças da mesa de combate: atalhos e menus, fila de comandos e caminho. Uso: npx tsx tests/unit/test-vtt-combate-mesa.ts */
import { createInitialCharacter, normalizeItemContent, type Character } from "../../src/lib/character";
import { suavizar } from "../../src/features/vtt/combate/Deslocamento";
import { alcanceCurto, atalhosDaBarra, montarArsenal, nomeProprio, opcoesContra, opcoesDeApoio, type Arsenal, type Catalogos, type Opcao } from "../../src/features/vtt/combate/arsenal";
import { cortarEm } from "../../src/features/vtt/combate/caminho";
import { criarFilaDoCombate, type Guardada, type Resposta } from "../../src/features/vtt/combate/fila";
import { aplicarComando, comecarCombate, type EstadoTrilha } from "../../src/features/vtt/combate/modelo";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}

// ── Atalhos ──
const o = (chave: string, x: Partial<Opcao> = {}): Opcao => ({
  chave, categoria: "atacar", opcaoId: chave, nome: chave, pa: 2, mana: null, alcance: "", teste: null, dano: null, municao: null, tipo: null,
  icone: {}, apoio: false, pessoal: false, corpoACorpo: false, efeito: null, cabeA: () => true, ...x,
});
const cheio = (armas: number, magias: number, itens: number): Arsenal => ({
  atributos: [], pericias: [], magista: false, defesas: [],
  armas: Array.from({ length: armas }, (_, i) => o(`a${i}`)), desarmado: o("mao", { corpoACorpo: true, cabeA: (m) => m <= 1 }),
  magias: Array.from({ length: magias }, (_, i) => o(`m${i}`, { categoria: "conjurar" })),
  acessoRapido: Array.from({ length: itens }, (_, i) => o(`i${i}`, { categoria: "item" })), mochila: [], vertentes: "", ordem: [], objetos: [], noChao: [], paraSacar: { rapido: [], mochila: [] }, recargas: [], semRecarga: {}, noLugarDoDisparo: [],
});
const nomes = (l: readonly Opcao[]) => l.map((x) => x.chave).join(" ");
igual("três armas, duas magias e um item", nomes(atalhosDaBarra(cheio(5, 5, 5))), "a0 a1 a2 m0 m1 i0");
igual("a vaga da arma vai para as magias", nomes(atalhosDaBarra(cheio(1, 5, 1))), "a0 m0 m1 m2 m3 i0");
igual("sem magia, sobra para arma e item", nomes(atalhosDaBarra(cheio(4, 0, 3))), "a0 a1 a2 a3 i0 i1");
igual("ficha vazia não tem atalho", nomes(atalhosDaBarra(cheio(0, 0, 0))), "");

// ── Contra quem ──
const a: Arsenal = { ...cheio(0, 0, 0), armas: [o("faca", { corpoACorpo: true, cabeA: (m) => m <= 1 }), o("pistola", { cabeA: (m) => m <= 30 })],
  magias: [o("raio", { categoria: "conjurar", cabeA: (m) => m <= 10 }), o("cura", { categoria: "conjurar", apoio: true, cabeA: (m) => m <= 1 }), o("eu", { categoria: "conjurar", pessoal: true })] };
const lista = (m: number) => opcoesContra(a, m).map((x) => x.opcao.chave + (x.fora ? "*" : "")).join(" ");
igual("ao lado, o corpo a corpo vem primeiro", lista(1), "faca mao pistola raio");
igual("de longe, o que não alcança vai para o fim", lista(12), "pistola faca* mao* raio*");
igual("o aliado só recebe ajuda que alcança", nomes(opcoesDeApoio(a, 1)), "cura");
igual("longe demais não há ajuda", nomes(opcoesDeApoio(a, 5)), "");

// ── Textos do livro ──
igual("nome em caixa de título", nomeProprio("ESFERAS DE IMPACTO"), "Esferas de Impacto");
igual("alcance corpo a corpo", alcanceCurto("Pessoal"), "Pessoal");

// ── Da ficha ──
const granada = normalizeItemContent({ slug: "granada", nome: "Granada", categoria: "explosivo", descricao_longa: "- **Alcance:** 10 metros\n\n- **PA para uso:** 2", estatisticas: { campos_tabela: { PA: "2" } }, payload_automacao: { efeitos: [] } });
igual("granada lê o PA e o alcance do livro", [granada.custoPaUso, granada.alcanceArremessoMetros], [2, 10]);
const mina = normalizeItemContent({ slug: "mina", nome: "Mina", categoria: "explosivo", estatisticas: { campos_tabela: { PA: "2" } }, payload_automacao: { efeitos: [] } });
igual("mina não ganha alcance de arremesso", mina.alcanceArremessoMetros, null);
const inst = (id: string, estado: string, quantidade = 1) => ({ id, itemSlug: "granada", itemNome: "Granada", categoria: "explosivo", quantidade, estado, adquiridoEm: "2026-12-01T00:00:00Z" });
const ficha = { ...createInitialCharacter(null, "Teste"), inventario: [inst("x", "acesso_rapido", 2), inst("y", "mochila"), inst("z", "abrigo"), inst("w", "acesso_rapido", 0)] } as unknown as Character;
const deFicha = montarArsenal(ficha, { items: [granada], spells: [], combatActions: [], regras: null } as unknown as Catalogos);
igual("Acesso Rápido e Mochila separados, sem o Abrigo nem o que acabou", [nomes(deFicha.acessoRapido), nomes(deFicha.mochila)], ["item:x", "item:y"]);
igual("a granada soma o saque ao uso e mostra o alcance", [deFicha.acessoRapido[0].pa, deFicha.acessoRapido[0].alcance, deFicha.acessoRapido[0].cabeA(10), deFicha.acessoRapido[0].cabeA(11)], [3, "10 m", true, false]);
igual("da Mochila, tirar custa 2 PA a mais", deFicha.mochila[0].pa, 4);
const remedio = (slug: string, pa: string) => normalizeItemContent({ slug, nome: slug, categoria: "farmacia", descricao_longa: "Recupera 1d6 PV.", estatisticas: { campos_tabela: { PA: pa } }, payload_automacao: { efeitos: [] } });
const comRemedio = { ...ficha, inventario: ["acesso_rapido", "mochila", "empunhado"].flatMap((estado) => ["dose", "kit"].map((slug) => ({ ...inst(`${slug}-${estado}`, estado), itemSlug: slug, itemNome: slug, categoria: "farmacia" }))) } as unknown as Character;
const paDe = (naMao: string[]) => { const a = montarArsenal(comRemedio, { items: [remedio("dose", "1"), remedio("kit", "2")], spells: [], combatActions: [], regras: null } as unknown as Catalogos, { caidas: [], naMao }); return Object.fromEntries([...a.acessoRapido, ...a.mochila].map((o) => [o.opcaoId, [o.pa, o.saque]])); };
igual("sacar e usar: 1 PA de uso vem junto, 2 PA somam", paDe([]), { "dose-acesso_rapido": [1, 0], "kit-acesso_rapido": [3, 1], "dose-empunhado": [1, 0], "kit-empunhado": [2, 0], "dose-mochila": [2, 1], "kit-mochila": [4, 2] });
igual("já sacado paga só o uso", [paDe(["kit-mochila"])["kit-mochila"], paDe(["dose-mochila"])["dose-mochila"]], [[2, 0], [1, 0]]);
igual("sem arma, sobra o ataque desarmado", [deFicha.armas.length, deFicha.desarmado.nome], [0, "Desarmado"]);

const faca = normalizeItemContent({ slug: "faca", nome: "Faca", categoria: "arma" });
const comFaca = { ...ficha, inventario: [...ficha.inventario!, { ...inst("f", "mochila"), itemSlug: "faca", itemNome: "Faca" }, { ...inst("g", "empunhado"), itemSlug: "faca", itemNome: "Faca" }, { ...inst("h", "empunhado"), itemSlug: "faca", itemNome: "Faca" }] } as unknown as Character;
igual("os objetos dizem onde estão, armas primeiro, sem Abrigo nem o que caiu", montarArsenal(comFaca, { items: [granada, faca], spells: [], combatActions: [], regras: null } as unknown as Catalogos, { caidas: ["h"], naMao: [] }).objetos.map((x) => `${x.id} ${x.onde}`), ["g Na mão", "f Mochila", "x Acesso Rápido", "y Mochila"]);

// ── Linha do caminho ──
const reta = [0, 1, 2, 3, 4].map((x) => ({ x, y: 0 }));
const corte = cortarEm(reta, [0, 1, 2, 3, 4], 2.5);
igual("Andar vira Correr no metro certo", [corte.troca, corte.antes.length, corte.depois.length], [{ x: 2.5, y: 0 }, 4, 3]);
igual("sem Correr, a linha é uma só", cortarEm(reta, [0, 1, 2, 3, 4], 10).depois.length, 0);
const zigue = suavizar([0, 1, 2, 3, 4].map((x) => ({ x, y: x % 2 })));
igual("suavizar mantém as pontas e os pontos", [zigue.length, zigue[0], zigue[4]], [5, { x: 0, y: 0 }, { x: 4, y: 0 }]);

// ── Fila ──
async function fila() {
  const inicio = comecarCombate([{ id: "k", nome: "K", lado: "pj" }, { id: "v", nome: "V", lado: "pn" }], null);
  const gasto = (g: { estado: EstadoTrilha | null } | null) => g?.estado?.participantes.find((p) => p.id === "k")?.paGasto ?? null;
  let tela: Guardada | null = null, servidor: Guardada = { estado: inicio, revisao: 1 }, erro = "";
  const f = criarFilaDoCombate({ mostrar: (g) => { tela = g; }, falhou: (e) => { erro = e; }, reler: async () => servidor });
  f.receber(servidor);
  const gastar = (e: EstadoTrilha) => aplicarComando(e, { t: "acao", id: "k", pa: 1 });
  const aceita = async (): Promise<Resposta> => { servidor = { estado: gastar(servidor.estado!), revisao: servidor.revisao + 1 }; return { ok: true, guardada: servidor }; };
  f.pedir(gastar, aceita); f.pedir(gastar, aceita);
  igual("dois gastos aparecem na hora", gasto(tela), 2);
  // O eco do primeiro chega com o segundo ainda no caminho.
  f.receber({ estado: gastar(inicio), revisao: 2 });
  igual("o eco não conta o gasto duas vezes", gasto(tela), 2);
  await f.assentar();
  igual("depois de confirmar, tela e servidor batem", [gasto(tela), gasto(servidor)], [2, 2]);
  f.receber({ estado: inicio, revisao: 1 });
  igual("um eco atrasado não volta no tempo", gasto(tela), 2);
  f.pedir(gastar, async () => ({ ok: false, erro: "não deu" }));
  igual("o recusado aparece até a resposta", gasto(tela), 3);
  await f.assentar();
  igual("e volta ao que o servidor diz", [gasto(tela), erro], [2, "não deu"]);
  f.pedir(gastar, async () => { throw new Error("rede"); });
  await f.assentar();
  igual("sem rede, o PA também volta", gasto(tela), 2);
  // O aviso do servidor se perdeu: conferir traz a mudança dos outros.
  servidor = { estado: gastar(servidor.estado!), revisao: servidor.revisao + 1 };
  await f.conferir();
  igual("conferir alcança o servidor", gasto(tela), 3);
  let leituras = 0;
  const lenta = criarFilaDoCombate({ mostrar: (g) => { tela = g; }, falhou: () => {}, reler: async () => (++leituras < 3 ? null : servidor), insistir: [1, 1] });
  await lenta.conferir();
  igual("se o banco falha, conferir insiste", [leituras, gasto(tela)], [3, 3]);
  igual("a revisão diz até onde a tela foi", f.revisao() > 0, true);
  let chegou = false;
  f.pedir(gastar, async () => { chegou = true; return { ok: true, guardada: servidor }; });
  f.receber({ estado: null, revisao: 9 });
  await f.assentar();
  igual("combate encerrado descarta o que ainda não saiu", [chegou, tela!.estado], [false, null]);
}
fila().then(() => { console.log(`\n${total - falhas}/${total}`); process.exit(falhas ? 1 : 0); });
