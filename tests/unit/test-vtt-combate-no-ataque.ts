/**
 * Magias que mudam um ataque, o dano e os outros testes.
 * Uso: npx tsx tests/unit/test-vtt-combate-no-ataque.ts
 */
import type { TableLogEntry } from "../../src/lib/table";
import { deMetros, metrosEntre } from "../../src/features/vtt/combate/area";
import { atalhosDaBarra, daMateria, porNoAtalho, type Arsenal, type Opcao } from "../../src/features/vtt/combate/arsenal";
import { efeitoNovo, revestimentoAoRecarregar, type Efeito } from "../../src/features/vtt/combate/efeitos";
import {
  armaDoArsenal, blindar, cargaDe, chavesDoTeste, daMagia, danoDaRajada, ehDeArremesso, ehProjetilFisico, extrasDeQuemSofre, extrasDoAtaque, extrasDoRevestimento, parcelasDasChaves, penalidadeDoGiro, textoDoExtra,
} from "../../src/features/vtt/combate/noAtaque";
import { cruzaGiro, pelaSuperficie, superficies } from "../../src/features/vtt/combate/quique";
import { dadosDosExtras, extrasDosGolpes, lerTrocas, partesDoDano, somaDosExtras } from "../../src/features/vtt/combate/troca";
import { paraMundo, type Segmento } from "../../src/features/vtt/dominio/visao";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const ef = (magia: string, x: Partial<Efeito> = {}) => efeitoNovo({ id: magia, magia, de: "a", em: "a", vertente: 2, ...x });

// ── No ataque
const meus = [ef("cinetica_embalo"), ef("biotica_hiperforca")], golpe = { rodada: 3, corpoACorpo: true, arremesso: false };
igual("corpo a corpo leva Embalo e Hiperforça", extrasDoAtaque(meus, "a", golpe).map((x) => x.nome), ["Embalo", "Hiperforça"]);
igual("no arremesso, só o Embalo; no tiro, nenhum", [extrasDoAtaque(meus, "a", { ...golpe, corpoACorpo: false, arremesso: true }).length, extrasDoAtaque(meus, "a", { ...golpe, corpoACorpo: false }).length], [1, 0]);
igual("Hiperforça vale uma vez por rodada", extrasDoAtaque([ef("biotica_hiperforca", { usadoEm: 3 })], "a", golpe).length, 0);
const extras = extrasDoAtaque(meus, "a", golpe);
igual("2d6 do Embalo e 1d4 da Hiperforça", dadosDosExtras(extras), [6, 6, 4]);
igual("soma dos extras", somaDosExtras(extras, [5, 3, 2]), 12);
igual("dano da Rajada", [0, 1, 2].map((i) => danoDaRajada(i, 2)), ["2d8+2", "1d10+2", "1d10+2"]);
igual("balas –1, flechas e arremessos –2, energia passa", ["ARMAS DE FOGO", "ARMAS DE DISPARO", "ARMAS BRANCAS", "ARMAS DE ENERGIA"].map(penalidadeDoGiro), [-1, -2, -2, 0]);
igual("feixe não é projétil", [ehProjetilFisico("ARMAS DE ENERGIA"), ehProjetilFisico("ARMAS DE FOGO")], [false, true]);
igual("a Lança do Arsenal também se arremessa", daMateria(ef("material_arsenal", { escolha: 1 }), 2, 1, 0).flatMap((o) => [o, o.outro!]).map((o) => [o.nome, o.dano, o.teste, o.cabeA(15)]), [["Lança", "1d6+2", "Luta +3", false], ["Lança", "1d6+2", "Pontaria +2", true]]);
igual("escudo e munição não atacam", [6, 7].map((escolha) => armaDoArsenal(ef("material_arsenal", { escolha }))), [null, null]);

// ── No dano
const protegido = [ef("cinetica_pelicula"), ef("biotica_plasticidade", { escolha: 2 }), ef("material_blindagem", { pd: 8 })];
const segura = extrasDeQuemSofre(protegido, "a", { rodada: 1, subtipo: "cortante" });
igual("Película tira 1d6 e Pele Escamada tira 2", [dadosDosExtras(segura), somaDosExtras(segura, [4])], [[6], -6]);
igual("contra fogo, nenhuma das duas", extrasDeQuemSofre(protegido, "a", { rodada: 1, subtipo: "igneo" }).length, 0);
igual("a Blindagem segura 8 e passa o resto", [blindar(protegido, "a", "fisico", 11)?.segurou, blindar(protegido, "a", "fisico", 11)?.resto], [8, 3]);
igual("dano psíquico atravessa", blindar(protegido, "a", "psiquico", 5), null);

// ── Nos testes
igual("Blindagem pesa em Mobilidade; Hiperforça soma em Vigor", [daMagia(protegido, "a", "mobilidade"), daMagia(meus, "a", "vigor"), daMagia(meus, "a", "logica")], [[{ nome: "Blindagem", valor: -1 }], [{ nome: "Hiperforça", valor: 1 }], []]);
const malha = ["a", "b", "c"].map((em) => efeitoNovo({ id: `m1:${em}`, magia: "sinaptica_enlace", de: "a", em, feito: em !== "c" })), nomes = { rodada: 2, pericia: "logica", nomeDe: (id: string) => id.toUpperCase() };
igual("Enlace: só o marcador dos outros", chavesDoTeste(malha, "a", nomes).map((c) => c.nome), ["Usa o marcador de B"]);
igual("duas chaves do Enlace contam uma", parcelasDasChaves(chavesDoTeste(malha, "c", nomes), ["enlace:a", "enlace:b"]).length, 1);
igual("já usado na rodada", chavesDoTeste([{ ...malha[0], usadoEm: 2 }, malha[1]], "a", nomes).length, 0);
igual("a carga guarda o tipo", cargaDe([ef("energetica_absorver_energia", { alvo: "gelido" })], "a")?.subtipo, "gelido");

// ── O caminho do projétil
const m = (x: number, y: number) => deMetros({ x, y }), parede = (ax: number, ay: number, bx: number, by: number): Segmento => ({ a: paraMundo(m(ax, ay)), b: paraMundo(m(bx, by)) } as Segmento);
const sala = [parede(0, 4, 12, 4), parede(5, -1, 5, 1)], ricos = superficies(m(0, 0), m(10, 0), sala);
igual("com um muro no meio, a parede do fundo rebate", ricos.length > 0 && ricos.every((r) => Math.abs(metrosEntre(m(0, 0), r.ponto) + metrosEntre(r.ponto, m(10, 0)) - r.metros) < 1e-6), true);
igual("do caminho mais curto ao mais longo", ricos.map((r) => r.metros).every((x, i, l) => !i || x >= l[i - 1]), true);
igual("sem parede, sem superfície", superficies(m(0, 0), m(10, 0), []).length, 0);
igual("pela cama, a soma dos trechos", Math.round(pelaSuperficie(m(0, 0), m(6, 0), m(3, 4)).metros), 10);
igual("a linha atravessa o giro, passa longe, ou nasce dentro com o alvo", [cruzaGiro([m(0, 0), m(10, 0)], [m(5, 1)]), cruzaGiro([m(0, 0), m(10, 0)], [m(5, 4)]), cruzaGiro([m(0, 0), m(1, 0)], [m(0, 0)])], [true, false, false]);

// ── Registro
const quem = (tokenId: string, pn: boolean) => ({ tokenId, characterId: null, nome: tokenId, pn });
const passo = (id: string, type: string, extra: object) => ({ id, campaign_id: "c", character_id: null, type, visibility: "public", created_at: new Date(1_000_000).toISOString(), payload: {
  troca: true, workflowId: "w", grupoId: "g", grupoIndice: 0, grupoTamanho: 1, sceneId: "s", atacante: quem("a", false), alvoOriginal: quem("b", true), dadosAtaque: [5], dadoNormal: 5, totalAtaque: 9, corpoACorpo: false, armaNome: "Pistola",
  parcelasAtaque: [], ajustesAtaque: [], sobrecarga: "normal", disparos: 1, danoFormula: "1d8", paGasto: 2, ...extra } } as unknown as TableLogEntry);
const [t] = lerTrocas([passo("1", "attack_declared", { projetil: true, quique: { ponto: { q: 1, r: 2 }, por: "cama" }, defletir: { por: quem("b", true), dado: 2, total: 6 } })], "s");
igual("a troca lê o desvio e quem tentou desviar", [t?.projetil, t?.quique?.por, t?.alvos[0]?.defletir?.total], [true, "cama", 6]);

// ── De que é o dano
const capa = (armaId: string, escolha: number, usadoEm: number | null = null) => efeitoNovo({ id: `r-${armaId}`, magia: "energetica_revestimento", escolha, vertente: 1, de: "a", em: "a", arma: { id: armaId, nome: armaId }, usadoEm });
igual("com duas armas revestidas, vale a película da usada", extrasDoRevestimento([capa("faca", 1), capa("facao", 0)], "a", "facao", 1).map(textoDoExtra), [{ conta: "+1d4+1", de: "ígneo" }]);
igual("uma vez por rodada, e só na arma revestida", [extrasDoRevestimento([capa("facao", 0, 1)], "a", "facao", 1), extrasDoRevestimento([capa("facao", 0)], "a", "outra", 1)], [[], []]);
igual("faca e shuriken são lançadas; arco, pistola e feixe atiram", ["ARMAS BRANCAS", "ARMAS DE ARREMESSO E DISPARO", "ARMAS DE DISPARO", "ARMAS DE FOGO", "ARMAS DE ENERGIA"].map(ehDeArremesso), [true, true, false, false, false]);
igual("a arma de tiro revestida não conta: quem atinge é a munição", [0, 1, 2].flatMap((n) => extrasDoRevestimento([capa("pistola", n)], "a", "pistola:municao", 1)), []);
igual("munição revestida conta, no fogo e no gelo", [0, 1].flatMap((n) => extrasDoRevestimento([capa("pistola:municao", n)], "a", "pistola:municao", 1)).map(textoDoExtra).map((x) => x.conta), ["+1d4+1", "–1d4"]);
igual("feixe e magia não levam revestimento", extrasDoRevestimento([capa("pistola", 0)], "a", undefined, 1), []);
{
  const carregada = { id: "pistola:municao", nome: "Munição" }, id = (x: ReturnType<typeof revestimentoAoRecarregar>) => [x.mudar?.id ?? null, x.tirar?.id ?? null];
  igual("a munição revestida leva o efeito para a arma", id(revestimentoAoRecarregar([capa("kit", 0), capa("pistola:municao", 1)], "a", { de: "kit", trocou: false, carregada })), ["r-kit", "r-pistola:municao"]);
  igual("munição comum numa arma vazia vem sem ele; completando, ele fica", [true, false].map((trocou) => id(revestimentoAoRecarregar([capa("pistola:municao", 0)], "a", { de: "kit", trocou, carregada }))), [[null, "r-pistola:municao"], [null, null]]);
  const fogo = { nome: "Ígneo", sinal: 1 as const, mod: 1, efeitoId: "f" }, gelo = { nome: "Gélido", sinal: -1 as const, mod: 0, efeitoId: null };
  const a = { workflowId: "1", dano: null, extras: [fogo, gelo] }, b = { workflowId: "2", dano: null, extras: [fogo, gelo] }, nomes = (l: { nome: string }[][]) => l.map((x) => x.map((y) => y.nome));
  igual("Rajada dividida: o fogo entra num golpe só, o gelo em todos", nomes(extrasDosGolpes([a, b], [a, b])), [["Ígneo", "Gélido"], ["Gélido"]]);
  igual("um de cada vez, o segundo golpe já vai sem o fogo", nomes(extrasDosGolpes([{ ...a, dano: 5 }, b], [b])), [["Gélido"]]);
}
const golpeIgneo = { subtipoDano: "cortante", tipoDano: "fisico", dadosExtras: [3], extras: [{ nome: "Ígneo", sinal: 1, mod: 1, efeitoId: "r" }] };
igual("10 de dano: 6 cortante e 4 ígneo", partesDoDano(golpeIgneo, 10), [{ valor: 6, tipo: "cortante" }, { valor: 4, tipo: "ígneo" }]);
igual("sem magia, um tipo só", partesDoDano({ subtipoDano: "cortante" }, 6), [{ valor: 6, tipo: "cortante" }]);

// ── Atalhos da barra
igual("trocar de vaga", porNoAtalho(["x", "y", "z"], "z", 0), ["z", "y", "x"]);
igual("entra no lugar de outra, que sai", porNoAtalho(["x", "y", "z"], "w", 1), ["x", "w", "z"]);
const op = (chave: string): Opcao => ({ chave, categoria: "atacar", opcaoId: chave, nome: chave, pa: 2 } as Opcao);
const arsenal = { armas: ["a1", "a2"].map(op), desarmado: op("nada"), magias: [op("m1"), op("m2")], acessoRapido: [op("i1")], mochila: [], noLugarDoDisparo: [], ordem: ["m2", "sumiu"] } as unknown as Arsenal;
igual("a ordem guardada vem primeiro, e a vaga vazia é preenchida", atalhosDaBarra(arsenal).map((o) => o.chave).slice(0, 2), ["m2", "a1"]);

console.log(`\n${total - falhas}/${total}`);
process.exit(falhas ? 1 : 0);
