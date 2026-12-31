/**
 * A troca de ataque e defesa: contas (cap. 21 e 14) e leitura do registro.
 * Uso: npx tsx tests/unit/test-vtt-combate-troca.ts
 */
import type { TableLogEntry } from "../../src/lib/table";
import {
  cdDoAtaque, largouODado, quemDecide, erraSemDefesa, ajustesDaDefesa, ajustesDoAtaque, componentesDoDano, defesaAutomaticaDe, defesasPossiveis, desfecho, daCriatura, emComum, lerTrocas, modificadorDaDefesa, nomeDaMargem, opcoesDeJson, podeTrocarODado, repartir,
} from "../../src/features/vtt/combate/troca";
import { coladoEm } from "../../src/features/vtt/combate/cobertura";
import { cobrarSobrecarga, devolverSobrecarga, lerCobranca } from "../../src/lib/character/sobrecargaCobranca";
import { consumeAttackAmmo, devolverMunicaoDoAtaque } from "../../src/lib/character/ammunition";
import { damageDice } from "../../src/lib/character/attack";
import { normalizeCharacter } from "../../src/lib/character";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const curto = (d: ReturnType<typeof desfecho>) => [d.margem, d.acertou, d.bloqueou, d.regioes.length];

// ── Contas
igual("dano com dado; o do crítico entra a mais", [damageDice("2d6+3", false), damageDice("2d6 + 3", true)], [{ quantidade: 2, lados: 6, mod: 3 }, { quantidade: 3, lados: 6, mod: 3 }]);
igual("desarmado não rola, e no crítico rola 1d4", [damageDice("3", false), damageDice("3", true), damageDice(null, true)], [null, { quantidade: 1, lados: 4, mod: 3 }, null]);
igual("empate é de quem ataca", curto(desfecho(12, { tipo: "esquivar", total: 12 })), [0, true, false, 1]);
igual("empate no Bloquear é do escudo", curto(desfecho(12, { tipo: "bloquear", total: 12 })), [0, false, true, 0]);
igual("aparou", curto(desfecho(12, { tipo: "aparar", total: 13 })), [-1, false, false, 0]);
igual("bloquear vencido acerta", curto(desfecho(12, { tipo: "bloquear", total: 9 })), [3, true, false, 3]);
igual("sem defesa conta contra 4", curto(desfecho(11, null)), [7, true, false, 4]);
igual("sem defesa, o corpo a corpo nunca erra", curto(desfecho(4, null)), [0, true, false, 1]);
igual("à distância, erra se não alcança a CD", curto(desfecho(7, null, false, { cd: 9, podeErrar: true })), [-2, false, false, 0]);
igual("igualar a CD acerta", curto(desfecho(9, null, false, { cd: 9, podeErrar: true })), [0, true, false, 1]);
igual("a CD do narrador manda na margem", [curto(desfecho(12, null, false, { cd: 5, podeErrar: true })), curto(desfecho(12, null, false, { cd: 11, podeErrar: false }))], [[7, true, false, 4], [1, true, false, 1]]);
igual("quem pode errar sem defesa", [{}, { corpoACorpo: true }, { emArea: true }, { metade: true }, { resiste: true }].map(erraSemDefesa), [true, false, false, false, false]);
igual("sem CD válida, conta contra 4", [cdDoAtaque({}), cdDoAtaque({ cdDoAtaque: 12 }), cdDoAtaque({ cdDoAtaque: 31 })], [4, 12, 4]);
igual("a CD pode ser zero ou negativa", [0, -3].map((n) => cdDoAtaque({ cdDoAtaque: n })), [0, -3]);
igual("a margem conta contra a CD negativa", curto(desfecho(-2, null, false, { cd: -3, podeErrar: true })).slice(0, 2), [1, true]);
igual("o modificador da defesa: sem Reação são 2 a menos", [modificadorDaDefesa(5, true), modificadorDaDefesa(5, false), modificadorDaDefesa(1, false)], [5, 3, -1]);
igual("sem Reação: –2, uma vez só", ajustesDaDefesa({ reacao: false, ajuste: 1 }), [{ nome: "Ajuste", valor: 1 }, { nome: "Sem Reação", valor: -2 }]);
igual("Correr só pesa à distância", [ajustesDoAtaque({ corpoACorpo: true, correu: true, distancia: 0, rajada: 0, ajuste: 0 }).length, ajustesDoAtaque({ corpoACorpo: false, correu: true, distancia: -2, rajada: -1, ajuste: 0 }).map((x) => x.valor)], [0, [-1, -2, -1]]);
igual("nomes da margem", [7, 3, 0, -2, -6, -7].map((m) => nomeDaMargem(m, false).nome), ["Sucesso crítico", "Sucesso padrão", "Sucesso limitado", "Falha limitada", "Falha padrão", "Falha crítica"]);

const guarda = { corpo: 2, reflexos: 3, luta: 1, pdDoEscudo: 5, armaDeAparar: true, incapaz: false };
igual("corpo a corpo: as três defesas", defesasPossiveis(guarda, true).map((o) => [o.tipo, o.bonus]), [["aparar", 3], ["bloquear", 5], ["esquivar", 5]]);
igual("tiro não se apara", defesasPossiveis(guarda, false).map((o) => o.tipo), ["bloquear", "esquivar"]);
igual("escudo quebrado e sem arma de aparar", defesasPossiveis({ ...guarda, pdDoEscudo: 0, armaDeAparar: false }, true).map((o) => o.tipo), ["esquivar"]);
igual("Inconsciente não se defende", defesasPossiveis({ ...guarda, incapaz: true }, true), []);
igual("preferida que não cabe vira Esquivar", defesaAutomaticaDe("aparar", defesasPossiveis(guarda, false))?.tipo, "esquivar");
igual("Eu escolho para no narrador", defesaAutomaticaDe("escolho", defesasPossiveis(guarda, true)), null);

igual("repartir tira do outro", repartir({ a: 3 }, "b", 1, 3), { a: 2, b: 1 });
igual("repartir: zero sai da lista", repartir({ a: 2, b: 1 }, "b", 0, 3), { a: 2 });
igual("repartir sem passar do X", repartir({ a: 1, b: 1 }, "a", 9, 3), { a: 3 });

// ── Sobrecarga e munição: o que sai volta igual
const ficha = normalizeCharacter({ nome: "T", atributos: { corpo: 2, mente: 2, animo: 2 }, sobrecarga_usada_dia: 3, recursos_atuais: { pv: 10, pe: 10, mana: 5, integridade: 9 }, ruptura_desde_descanso: true } as never);
const c = cobrarSobrecarga(ficha, 3, [2]);
igual("além do limite cobra Integridade", [c.cobranca.faixa, c.cobranca.titulo, c.character.recursos_atuais?.integridade], ["ultrapassa", "1d4 (2)", 7]);
const v = devolverSobrecarga(c.character, lerCobranca(JSON.parse(JSON.stringify(c.cobranca)))!)!;
igual("devolver volta à ficha de antes", [v.sobrecarga_usada_dia, v.recursos_atuais?.integridade, v.perdas_sobrecarga ?? []], [3, 9, ficha.perdas_sobrecarga ?? []]);
const armado = { ...ficha, inventario: [{ id: "p", itemSlug: "pistola", itemNome: "Pistola", quantidade: 1, estado: "empunhado", municaoAtual: 6 }] } as typeof ficha;
const tiro = consumeAttackAmmo(armado, [{ slug: "pistola", subtipo: "ARMAS DE FOGO", usesAmmunition: true, municaoMax: 12, municaoCompativelSlug: "mun_pistola" }], { weaponInstanceId: "p", quantidade: 2 });
igual("munição gasta e devolvida", [tiro.character.inventario?.[0].municaoAtual, devolverMunicaoDoAtaque(tiro.character, { instanceId: tiro.consumedFromInstanceId!, flechaSlug: tiro.consumedFlechaSlug, quantidade: 2 }).inventario?.[0].municaoAtual], [4, 6]);

// ── Registro
let n = 0;
const log = (type: string, payload: Record<string, unknown>): TableLogEntry =>
  ({ id: `l${++n}`, campaign_id: "c", character_id: null, type, visibility: "public", payload, created_at: new Date(1_000_000 + n * 1000).toISOString() } as TableLogEntry);
const mara = { tokenId: "m", characterId: "cm", nome: "Mara", pn: false }, vosek = { tokenId: "v", characterId: "cv", nome: "Vosek", pn: true }, ilo = { tokenId: "i", characterId: "ci", nome: "Ilo", pn: false };
const base = {
  troca: true, sceneId: "s", workflowId: "w1", grupoId: "g1", grupoIndice: 0, grupoTamanho: 1, atacante: mara, alvoOriginal: vosek, armaNome: "Katana", corpoACorpo: true,
  dadosAtaque: [8], dadoNormal: 8, parcelasAtaque: [{ nome: "Corpo", valor: 3 }], ajustesAtaque: [], totalAtaque: 11, dadoSobrecarga: 5, sobrecarga: "pendente", disparos: 1, danoFormula: "1d8+3", paGasto: 2,
};
const linha: TableLogEntry[] = [];
const passo = (type: string, payload: Record<string, unknown>) => { linha.unshift(log(type, payload)); return lerTrocas(linha, "s")[0]; };
igual("nasce esperando a defesa, com o Dado de Sobrecarga em aberto", (({ fase, sobrecarga }) => [fase, sobrecarga?.estado])(passo("attack_declared", base)), ["defesa", "pendente"]);
igual("a proposta aparece para o narrador", passo("attack_defense_proposed", { workflowId: "w1", defesa: "esquivar", dado: 4, reacao: true })?.alvos[0].proposta, { tipo: "esquivar", dado: 4, reacao: true });
const def = { ...base, sobrecarga: "normal", defesaTipo: "esquivar", defesaNome: "Esquivar", dadosDefesa: [4], totalDefesa: 6, margem: 5, acertou: true, bloqueou: false, regioesPermitidas: ["tronco", "bracos", "pernas"], usouReacao: true };
const acertou = passo("attack_defended", def);
igual("acertou, escolhe a Região", [acertou.fase, acertou.alvos[0].regioes.length, acertou.alvos[0].defesa?.total, acertou.alvos[0].proposta], ["regiao", 3, 6, null]);
igual("dano rolado", (({ fase, alvos }) => [fase, alvos[0].dano])(passo("attack_resolved", { ...def, regiao: "tronco", dano: 9 })), ["dano", 9]);
passo("attack_damage_applied", { ...def, regiao: "tronco", dano: 6, danoBruto: 9, mitigado: 3, danoAplicado: true });
igual("na tela do jogador o PN não mostra PV", (({ fase, alvos }) => [fase, alvos[0].dano, alvos[0].aplicado?.final, alvos[0].aplicado?.pvDepois])(lerTrocas(linha, "s")[0]), ["fim", 9, 6, null]);
igual("o narrador vê", passo("attack_damage_snapshot", { workflowId: "w1", pvAntes: 20, pvDepois: 14, protecao: { tipo: "mit", antes: 3, depois: 2 } }).alvos[0].aplicado?.pvDepois, 14);
igual("desfeito", passo("attack_damage_undone", { workflowId: "w1", desfeito: true }).alvos[0].aplicado?.desfeito, true);
igual("outra cena não aparece", lerTrocas(linha, "outra"), []);
const voltou = passo("attack_defended", { ...def, workflowId: "w1b", voltouDe: "w1" });
igual("de volta a antes do dano: um ataque só, à espera da Região", [lerTrocas(linha, "s").length, voltou.fase, voltou.alvos.map((a) => [a.workflowId, a.dano, a.aplicado])], [1, "regiao", [["w1b", null, null]]]);
igual("voltar duas vezes: conta só o último", (({ fase, alvos }) => [fase, alvos.map((a) => a.workflowId)])(passo("attack_defended", { ...def, workflowId: "w1c", voltouDe: "w1b" })), ["regiao", ["w1c"]]);

// O Dado de Sobrecarga vem depois do resultado.
const pend = { ...def, sobrecarga: "pendente" }, errou = { ...pend, acertou: false, margem: -2, regioesPermitidas: [] };
const ler = (...ls: [string, Record<string, unknown>][]) => { const t = lerTrocas(ls.map(([a, b]) => log(a, b)).reverse(), "s")[0]; return [t.fase, t.sobrecarga?.estado, podeTrocarODado(t)]; };
igual("acertou: a Região e o dado juntos", ler(["attack_declared", base], ["attack_defended", pend]), ["regiao", "pendente", true]);
igual("errou: ainda dá para trocar", ler(["attack_declared", base], ["attack_defended", errou]), ["sobrecarga", "pendente", true]);
igual("errou e ficou com o Normal", ler(["attack_defended", { ...errou, sobrecarga: "normal" }]), ["fim", "normal", false]);
igual("rolado o dano, vale o Normal", ler(["attack_defended", pend], ["attack_resolved", { ...pend, regiao: "tronco", dano: 9 }]), ["dano", "normal", false]);
igual("a troca reabre a defesa", ler(["attack_declared", base], ["attack_defended", errou], ["attack_declared", { ...base, sobrecarga: "usada", reabriu: true }]), ["defesa", "usada", false]);
igual("e a defesa nova fecha", ler(["attack_defended", errou], ["attack_declared", { ...base, sobrecarga: "usada", reabriu: true }], ["attack_defended", { ...errou, sobrecarga: "usada" }]), ["fim", "usada", false]);

// Quem se defende também rola os dois dados, e escolhe depois de quem atacou.
const guardado = (dado: number, estado = "pendente") => ({ defesaSobrecarga: { dado, estado } });
const vez = (...ls: [string, Record<string, unknown>][]) => { const t = lerTrocas(ls.map(([a, b]) => log(a, b)).reverse(), "s")[0]; return [t.fase, t.prende, quemDecide(t).map((l) => l.nome).join()]; };
igual("o dado maior salva: a Região espera por quem se defendeu", vez(["attack_defended", { ...def, ...guardado(10) }]), ["escolha", true, "Vosek"]);
igual("o dado menor não pergunta nada", vez(["attack_defended", { ...def, ...guardado(3) }]), ["regiao", true, "Mara"]);
igual("o maior que não muda o resultado também não", vez(["attack_defended", { ...def, ...guardado(5) }]), ["regiao", true, "Mara"]);
igual("quem atacou escolhe antes", vez(["attack_defended", { ...pend, dadoSobrecarga: 9, ...guardado(10) }]), ["sobrecarga", true, "Mara"]);
igual("com o dado de quem atacou menor, passa direto a quem se defendeu", vez(["attack_defended", { ...pend, ...guardado(10) }]), ["escolha", true, "Vosek"]);
igual("quem protege é quem escolhe", vez(["attack_defended", { ...def, defesaTipo: "bloquear", bloqueadoPor: ilo, ...guardado(10) }]), ["escolha", true, "Ilo"]);
igual("ficou com o Normal: a Região segue", vez(["attack_defended", { ...def, ...guardado(10, "normal") }]), ["regiao", true, "Mara"]);
const salvou = { ...def, dadosDefesa: [10], totalDefesa: 12, margem: -1, acertou: false, regioesPermitidas: [], ...guardado(10, "usada") };
igual("trocou e escapou: acabou", vez(["attack_defended", salvou]), ["fim", false, "Mara"]);
const folga = { ...def, dadosDefesa: [4], totalDefesa: 12, margem: -1, acertou: false, regioesPermitidas: [], ...guardado(10) }, comFolga = lerTrocas([log("attack_defended", folga)], "s");
igual("já escapou, e o dado traz a folga de 7: escolhe sem prender ninguém", [comFolga[0].fase, comFolga[0].prende, largouODado(comFolga[0], comFolga)], ["escolha", false, false]);
const seguiu = lerTrocas([log("attack_declared", { ...base, workflowId: "w9", grupoId: "g9" }), log("attack_defended", folga)].reverse(), "s");
igual("a mesa seguiu: vale o que saiu", largouODado(seguiu.find((t) => t.grupoId === "g1")!, [...seguiu.map((t) => (t.grupoId === "g9" ? { ...t, em: t.em + 9000 } : t))]), true);
igual("a correção do narrador usa o dado que vale", lerTrocas([log("attack_defense_proposed", { workflowId: "w1", defesa: "esquivar", dado: 4, reacao: true, opcoes: [{ tipo: "esquivar", parcelas: [], bonus: 2 }] }), log("attack_defended", salvou)].reverse(), "s")[0].alvos[0].correcao?.dado, 10);

// Liberação automática: quem atacou responde pelo PN, e o narrador corrige até o dano sair.
const so = (...ls: [string, Record<string, unknown>][]) => lerTrocas(ls.map(([a, b]) => log(a, b)).reverse(), "s")[0].alvos[0];
const direto = { ...base, defesaSozinha: "rola" }, podia = { workflowId: "w1", defesa: "esquivar", dado: 4, reacao: true, escudo: 1, opcoes: [{ tipo: "bloquear", parcelas: [{ nome: "Corpo", valor: 2 }], bonus: 2 }, { tipo: "esquivar", parcelas: [], bonus: 0 }, { tipo: "correr" }] };
igual("a defesa sai sozinha", [so(["attack_declared", direto]).sozinha, so(["attack_declared", base]).sozinha], ["rola", null]);
igual("Prumo regrava o ataque sem pedir outra defesa", so(["attack_declared", direto], ["attack_declared", { ...direto, totalAtaque: 12 }]).chave, so(["attack_declared", direto]).chave);
igual("reaberta, é outra defesa", so(["attack_declared", { ...direto, reabriu: true }]).chave, "w1:2");
igual("o narrador corrige com o mesmo dado", (({ sozinha, correcao: c }) => [sozinha, c?.dado, c?.tipo, c?.escudo, c?.opcoes.map((o) => [o.tipo, o.bonus])])(so(["attack_defended", { ...direto, ...def }], ["attack_defense_proposed", podia])), [null, 4, "esquivar", 1, [["bloquear", 2], ["esquivar", 0]]]);
igual("a Cobertura Total guarda a defesa de antes", (({ correcao: c }) => [c?.grau, c?.tipo, c?.era])(so(["attack_defense_proposed", podia], ["attack_defended", { ...direto, ...def, defesaTipo: null, defesaNome: "Cobertura Total", usouReacao: false }])), [3, null, { tipo: "esquivar", reacao: true }]);
igual("o jogador não recebe com que corrigir", so(["attack_defended", { ...direto, ...def }]).correcao, null);
igual("rolado o dano, não se corrige mais", so(["attack_defense_proposed", podia], ["attack_defended", { ...direto, ...def }], ["attack_resolved", { ...direto, ...def, regiao: "tronco", dano: 9 }]).correcao, null);
igual("defesa de quem bloqueou por outro não se corrige", so(["attack_defense_proposed", podia], ["attack_defended", { ...direto, ...def, bloqueadoPor: ilo }]).correcao, null);

const duplo = { ...base, sobrecarga: null, dadoSobrecarga: null, grupoId: "g2", grupoTamanho: 2 };
const meia = [log("attack_declared", { ...duplo, workflowId: "a" })];
igual("grupo pela metade espera", lerTrocas(meia, "s"), []);
const dois = [log("attack_declared", { ...duplo, workflowId: "b", grupoIndice: 1, alvoOriginal: ilo }), ...meia];
igual("dois alvos, um teste", lerTrocas(dois, "s").map((t) => [t.fase, t.alvos.map((a) => a.alvo.nome)]), [["defesa", ["Vosek", "Ilo"]]]);
dois.unshift(log("attack_defended", { ...def, ...duplo, workflowId: "a", acertou: false, margem: -2 }));
igual("um escapou, o outro ainda defende", lerTrocas(dois, "s")[0].alvos.map((a) => a.fase), ["fim", "defesa"]);
const longe6 = [{ nome: "Distância", valor: -2 }, { nome: "Rajada", valor: -1 }], repartida = lerTrocas([
  log("attack_declared", { ...duplo, workflowId: "b", grupoIndice: 1, alvoOriginal: ilo, ajustesAtaque: longe6, totalAtaque: 8 }), log("attack_declared", { ...duplo, workflowId: "a", ajustesAtaque: [] })], "s")[0];
igual("Rajada dividida: um dado, e a distância é de cada alvo", [repartida.dado, repartida.alvos.map((a) => a.total)], [8, [11, 8]]);
igual("o que vale para todos fica com quem ataca; o resto, com cada um", emComum(repartida.alvos.map((a) => a.parcelas)), { comuns: [{ nome: "Corpo", valor: 3 }], proprias: [[], longe6] });
const deCostas = [...longe6, { nome: "Ponto cego", valor: 1 }];
igual("o que é de cada criatura fica com ela, mesmo se todas têm", emComum([deCostas, deCostas], daCriatura), { comuns: longe6, proprias: [[deCostas.at(-1)], [deCostas.at(-1)]] });
igual("com a mesma conta, nada se separa", emComum([longe6, longe6]), { comuns: longe6, proprias: [[], []] });
igual("bloqueio falho volta ao alvo", (() => { const l = [log("attack_declared", { ...base, sobrecarga: null, bloqueioFalhou: ilo })]; const t = lerTrocas(l, "s")[0]; return [t.fase, t.alvos[0].bloqueioFalhou?.nome]; })(), ["defesa", "Ilo"]);
igual("Dispersão além do alcance eficaz: metade em cada tipo de dano", componentesDoDano({ ...def, subtipoDano: "perfurante", tipoDano: "fisico", dispersao: "longe", extras: [{ nome: "Ígneo", sinal: 1, mod: 0, lados: 4 }], dadosExtras: [4] }, 5).map((x) => [x.subtipo, x.valor]), [["perfurante", 3], ["igneo", 2]]);
igual("a troca diz o que a Dispersão faz", ["perto", "longe", "x"].map((dispersao) => lerTrocas([log("attack_declared", { ...base, dispersao })], "s")[0].alvos[0].dispersao), ["perto", "longe", null]);
igual("só conta o que está colado no alvo", [1, 3].map((q) => coladoEm({ q: 4, r: 0 }, { id: "c", nome: "Caixa", pontos: [{ q: 4 - q, r: 0 }], pd: null, grande: false, grau: 1 })), [true, false]);
igual("cancelado", lerTrocas([log("attack_cancelled", base)], "s")[0].fase, "cancelada");

// Encerrar para o que espera alguém; reabrir volta ao mesmo ponto.
const fecha = (encerrado: boolean, workflowId = "w1", grupoId = "g1") => log("attack_closed", { workflowId, grupoId, encerrado });
const como = (l: TableLogEntry[]) => lerTrocas(l, "s").map((t) => [t.fase, t.encerrada, t.alvos.map((a) => [a.fase, a.encerrado])]);
igual("encerrado na defesa", como([fecha(true, base.workflowId, base.grupoId), log("attack_declared", base)]), [["fim", true, [["fim", true]]]]);
igual("reaberto, volta à defesa", como([fecha(false, base.workflowId, base.grupoId), fecha(true, base.workflowId, base.grupoId), log("attack_declared", base)]), [["defesa", false, [["defesa", false]]]]);
igual("encerrado na Região", como([fecha(true, base.workflowId, base.grupoId), log("attack_defended", { ...base, ...def })]), [["fim", true, [["fim", true]]]]);
igual("o dano que já tinha sido rolado entra", como([fecha(true, base.workflowId, base.grupoId), log("attack_resolved", { ...base, ...def, regiao: "tronco", dano: 9 })])[0][0], "dano");
igual("num grupo, quem escapou guarda o resultado", como([fecha(true, "a", "g2"), fecha(true, "b", "g2"), ...dois]), [["fim", true, [["fim", false], ["fim", true]]]]);

// A arma que golpeou e a que aparou escolhem a cena no mapa.
const espada = { slug: "armas_espada_longa", subtipo: "ARMAS BRANCAS", modo: null, propriedades: ["sangramento", "aparar"] }, faca = { slug: "armas_facas_de_arremesso", subtipo: "ARMAS DE ARREMESSO E DISPARO", modo: "arremesso", propriedades: ["arremesso"] };
const lida = (extra: Record<string, unknown>) => { const t = lerTrocas([log("attack_defended", { ...def, ...extra })], "s")[0]; return [t.armaUsada, t.alvos[0].defesa?.arma]; };
igual("a arma fica no ataque e na defesa", lida({ armaUsada: faca, defesaTipo: "aparar", armaDaDefesa: espada }), [faca, espada]);
igual("ataque de antes destes campos", lida({ defesaTipo: "aparar" }), [null, null]);
igual("só quem apara mostra a arma", lida({ armaUsada: faca, armaDaDefesa: espada }), [faca, null]);
const comEspada = defesasPossiveis({ ...guarda, aparaCom: espada }, true);
igual("a opção de Aparar leva a arma, também para a correção do narrador", [comEspada, opcoesDeJson(JSON.parse(JSON.stringify(comEspada)))].map((l) => l.map((o) => o.arma?.slug ?? null)), [["armas_espada_longa", null, null], ["armas_espada_longa", null, null]]);

console.log(falhas ? `\n${falhas} de ${total} falharam` : `\n${total} de ${total} ok`);
process.exit(falhas ? 1 : 0);
