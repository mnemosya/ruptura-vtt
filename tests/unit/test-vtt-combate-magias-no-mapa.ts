/** As magias no mapa: quando cada uma começa, fica, perde Durabilidade e sai. Uso: npx tsx tests/unit/test-vtt-combate-magias-no-mapa.ts */
import { type Caixa, type G, type Magia, type Pessoa, type Pt, type Quadro } from "../../src/features/vtt/combate/animacao/magias/base";
import { esporos } from "../../src/features/vtt/combate/animacao/magias/biotica";
import { ENTERRADA, enterrada, estase, giratoria, troca } from "../../src/features/vtt/combate/animacao/magias/cinetica";
import { fantasma, hesitacao, muralha, muralhaUsada, tunel, VOLTA } from "../../src/features/vtt/combate/animacao/magias/cognitiva";
import { crioforma, saturacao } from "../../src/features/vtt/combate/animacao/magias/energetica";
import { barreira, chegaOCaco, estilhacar } from "../../src/features/vtt/combate/animacao/magias/material";
import { enlace, isolar, marcador, pacote, ruidoso, ultimoCiclo } from "../../src/features/vtt/combate/animacao/magias/sinaptica";
import { resistida } from "../../src/features/vtt/combate/animacao/magias/vertentes";
import { assombrar, chaveDoSusto, comando, gaiola, grito, manada, marionete, nublar, veu } from "../../src/features/vtt/combate/animacao/magias/cognitiva3";
import { blackout, chaveDoEvitado, laplace, redline, usurpacao } from "../../src/features/vtt/combate/animacao/magias/sinaptica3";
import { type ContextoDasMagias, criarRoteiroDasMagias, orbitasDe, type Passo } from "../../src/features/vtt/combate/animacao/magias/roteiroDasMagias";
import type { NoMapa } from "../../src/features/vtt/combate/animacao/roteiro";
import { deMetros } from "../../src/features/vtt/combate/area";
import type { ConjuracaoLida } from "../../src/features/vtt/combate/conjuracao";
import { type Efeito, efeitoNovo } from "../../src/features/vtt/combate/efeitos";
import type { Troca } from "../../src/features/vtt/combate/troca";
import { coneDaMagia } from "../../src/features/vtt/combate/mira";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const em = (x: number, y: number) => deMetros({ x, y });
const quem = (tokenId: string) => ({ tokenId, characterId: null, nome: tokenId, pn: tokenId !== "ke" });
const conj = (p: Partial<ConjuracaoLida>): ConjuracaoLida => ({
  id: "m", passo: 0, sceneId: "s", rodada: 1, tipo: "conjurar", de: quem("ke"), para: null, magia: "material_barreira", escolha: 0, nivel: 1, vertente: 1, cd: 8, esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null, protegido: false,
  metros: null, destino: null, origem: null, teste: null, testada: null, resposta: null, freio: 0, liberada: true, dados: [], custo: {}, dispositivos: [], fim: { dano: null, feito: [], metros: null }, cancelada: false, desfeita: false, sobressalto: null, logId: "l", em: 0, mudou: 0, ...p,
}) as unknown as ConjuracaoLida;
const resposta = (passou: boolean, total = 5) => ({ dado: 5, parcelas: [], total, passou, reacao: false });
const abriga = { c: em(5, 5), forma: "parede" as const, tam: 2, a: em(5, 4), b: em(5, 6) };

function mesa(narrador = true) {
  const mapa = new Map<string, NoMapa>([["ke", { centro: em(0, 0), raio: 0.4, visto: true }], ["vi", { centro: em(5, 0), raio: 0.4, visto: true }], ["ba", { centro: em(5, 3), raio: 0.4, visto: true }]]);
  const casa = new Map([...mapa].map(([id, l]) => [id, l.centro])), ler = criarRoteiroDasMagias();
  let agora = 100_000;
  return {
    mapa,
    anda(id: string, x: number, y: number) { mapa.set(id, { ...mapa.get(id)!, centro: em(x, y) }); },
    le(s: number, cs: ConjuracaoLida[], es: Efeito[] = [], cena = "s", mais: Partial<ContextoDasMagias> = {}): Passo { agora += s * 1000; return ler(cs, es, cena, agora, { mapa, paredes: [], narrador, comNarrador: narrador, antes: (_c, t) => casa.get(t) ?? null, ...mais }); },
    get agora() { return agora; },
  };
}
const resumo = (p: Passo) => ({ toca: p.tocar.map((m) => (m.magia ? (m.pronta ? "pronta" : "começa") : "etiqueta")), acaba: p.acabar, tira: p.tirar });
const NADA = { toca: [], acaba: [], tira: [] }, COMECA = { toca: ["começa"], acaba: [], tira: [] };
const efeito = (p: Partial<Efeito> = {}) => efeitoNovo({ id: "m", magia: "material_barreira", de: "ke", lugar: abriga, pd: 5, pdMax: 5, ...p });

{ // o que dura
  const m = mesa(); m.le(0, []);
  const c = conj({ lugar: abriga, mudou: m.agora });
  igual("sem teste, a magia começa na hora", resumo(m.le(0.1, [c], [efeito()])), COMECA);
  igual("e não recomeça", resumo(m.le(1, [c], [efeito()])), NADA);
  igual("com desenho, dispensa o contorno", [...m.le(1, [c], [efeito()]).semMarca], ["m"]);
  igual("perdeu Durabilidade", m.le(1, [c], [efeito({ pd: 3 })]).golpear, ["m"]);
  igual("o efeito acabou: sai como na prancheta", resumo(m.le(1, [c], [])), { ...NADA, acaba: ["m"] });
  igual("e não volta", resumo(m.le(1, [c], [])), NADA);
}
{ // desfeita
  const m = mesa(); m.le(0, []);
  const c = conj({ lugar: abriga, mudou: m.agora });
  m.le(0.1, [c], [efeito()]);
  igual("desfeita, some na hora", resumo(m.le(1, [{ ...c, desfeita: true }], [efeito()])), { ...NADA, tira: ["m"] });
  igual("mesmo com o efeito ainda por sair", resumo(m.le(1, [{ ...c, desfeita: true }], [efeito()])), NADA);
}
{ // desencontros
  const m = mesa(); m.le(0, []);
  igual("o efeito chegou antes do registro: espera", [resumo(m.le(1, [], [efeito()])), [...m.le(0.1, [], [efeito()]).semMarca]], [NADA, ["m"]]);
  igual("chegou o registro: começa do começo", resumo(m.le(0.3, [conj({ lugar: abriga, mudou: m.agora })], [efeito()])), COMECA);
  const n = mesa(); n.le(0, []);
  const c = conj({ lugar: abriga, mudou: n.agora }); n.le(0.1, [c]);
  igual("o registro chegou antes do efeito: continua", resumo(n.le(3, [c])), NADA);
  igual("o efeito nunca veio: sai", resumo(n.le(6, [c])), { ...NADA, acaba: ["m"] });
}
{ // abrir a cena
  const m = mesa();
  const p = m.le(0, [conj({ lugar: abriga, mudou: 0 })], [efeito({ pd: 2 })]);
  igual("o que já valia ao abrir entra pronto, com as rachaduras", [resumo(p), p.tocar[0].golpeada], [{ ...NADA, toca: ["pronta"] }, true]);
  igual("o que já tinha acabado não toca", resumo(mesa().le(0, [conj({ mudou: 0, magia: "cinetica_enterrada", para: quem("vi") })])), NADA);
}
{ // Surto de Discrição
  const m = mesa(); m.le(0, []);
  const p = m.le(0.1, [conj({ lugar: abriga, discreta: true, mudou: m.agora })], [efeito({ discreta: true })]);
  igual("com Discrição nada toca, e a parede fica com o contorno", [resumo(p), [...p.semMarca]], [NADA, []]);
  igual("nem depois de abrir a cena de novo", resumo(mesa().le(0, [], [efeito({ discreta: true })])), NADA);
}
{ // um alvo que testa
  const m = mesa(); m.le(0, []);
  const c = conj({ magia: "cinetica_estase", para: quem("vi"), teste: "Resistir", liberada: false, fim: null, mudou: m.agora } as Partial<ConjuracaoLida>);
  igual("espera o teste", resumo(m.le(0.1, [c])), NADA);
  const passou = { ...c, testada: "Vigor", resposta: resposta(true, 12), liberada: true, fim: { dano: null, feito: [], metros: null }, mudou: m.agora } as ConjuracaoLida;
  igual("resolvida, dá um segundo para ler a faixa", resumo(m.le(0.2, [passou])), NADA);
  const p = m.le(1.1, [passou]);
  igual("resistiu: a cena mostra e some sozinha", [resumo(p), p.tocar[0].etiquetas?.linhas[0].rotulo?.texto, p.tocar[0].magia?.dura !== undefined], [COMECA, "Resistiu", true]);
  const refeito = { ...passou, desequilibrio: { antes: passou.resposta, surto: {} }, resposta: resposta(false, 4), mudou: m.agora } as unknown as ConjuracaoLida;
  m.le(0.2, [refeito], []);
  const q = m.le(1.1, [refeito], [efeito({ magia: "cinetica_estase", em: "vi", lugar: null })]);
  igual("o Desequilíbrio virou: toca de novo, agora pegando", [resumo(q).toca, q.tocar[0].etiquetas?.linhas[0].rotulo?.texto], [["começa"], "Agarrado"]);
  igual("cancelada antes do fim não toca", resumo(mesa().le(0, [{ ...c, cancelada: true }])), NADA);
}
{ // lançado contra a parede
  const c = (mudou: number) => conj({ magia: "cinetica_enterrada", para: quem("vi"), teste: "Resistir", testada: "Vigor", resposta: resposta(false, 4), dados: [3, 4], destino: em(9, 0), fim: { dano: 8, feito: ["vi"], metros: 4 }, mudou } as Partial<ConjuracaoLida>);
  const m = mesa(); m.le(0, []);
  const x = c(m.agora), p = m.le(0.1, [x]);
  igual("a barra e o lugar dele esperam a cena", [p.seguram, p.prendem.map((q) => q.id), resumo(p)], [[{ cena: "m", ids: ["vi"] }], ["vi"], NADA]);
  igual("ainda não saiu do lugar: espera a mesa levar", resumo(m.le(2, [x])), NADA);
  m.anda("vi", 9, 0); m.le(0.1, [x]);
  const q = m.le(1.1, [x]).tocar[0].etiquetas!;
  igual("levado: bate com o dano e fica Caído", [q.linhas[0].rotulo?.numero, q.magia?.[0].condicao?.texto, +(q.magia![0].em + 0.5).toFixed(2)], [8, "Caído", ENTERRADA.parede]);
  const n = mesa(false); n.le(0, []);
  const y = c(n.agora); n.le(0.1, [y]);
  const z = n.le(1.1, [y]).tocar[0];
  igual("sem a tela do narrador ninguém é levado: bate no chão, com o dano rolado", [z.etiquetas?.linhas[0].rotulo?.numero, +(z.etiquetas!.magia![0].em + 0.5).toFixed(2)], [8, ENTERRADA.chao]);
}
{ // Troca
  const mae = (mudou: number) => conj({ magia: "cinetica_troca", juntos: ["vi", "ke"], atingidos: ["vi"], mudou });
  const filha = (passou: boolean | null, mudou: number, mais = {}) => conj({ id: "f", grupo: "m", tipo: "atingir", magia: "cinetica_troca", para: quem("vi"), teste: "Resistir", testada: passou === null ? null : "Vigor", resposta: passou === null ? null : resposta(passou), liberada: passou !== null, fim: passou === null ? null : { dano: null, feito: [], metros: null }, mudou, ...mais } as Partial<ConjuracaoLida>);
  const m = mesa(); m.le(0, []);
  const a = mae(m.agora);
  igual("a Troca espera quem testa", [resumo(m.le(0.1, [a])), resumo(m.le(1.5, [filha(null, m.agora), a]))], [NADA, NADA]);
  const f = filha(false, m.agora);
  igual("os dois ficam onde estavam até a cena", (m.anda("vi", 0, 0), m.anda("ke", 5, 0), m.le(0.1, [f, a])).prendem.map((x) => x.id), ["vi", "ke"]);
  igual("e trocam", resumo(m.le(1.1, [f, a])), COMECA);
  const n = mesa(); n.le(0, []);
  const b = mae(n.agora), g = filha(true, n.agora); n.le(0.1, [g, b]);
  igual("resistiu: a Troca se quebra", n.le(1.1, [g, b]).tocar.map((x) => x.etiquetas?.linhas.map((l) => [l.alvo.id, l.rotulo?.texto])), [[["vi", "Resistiu"]]]);
  const o = mesa(); o.le(0, []);
  const h = filha(null, o.agora, { encerrada: true }); o.le(0.1, [h, mae(o.agora)]);
  igual("encerrada pelo narrador, não toca", resumo(o.le(1.5, [h, mae(o.agora)])).toca, []);
}
{ // área com vários
  const lugar = coneDaMagia(em(2, 0), em(6, 0), 6, []), m = mesa(false);
  const um = (id: string, alvo: string, passou: boolean, total: number) => conj({ id, grupo: "m", tipo: "atingir", magia: "material_estilhacar", para: quem(alvo), teste: "Esquivar", testada: "Esquivar", resposta: resposta(passou, total), dados: [3, 3], fim: { dano: 9, feito: [], metros: null }, mudou: m.agora } as Partial<ConjuracaoLida>);
  m.le(0, []);
  const mae = conj({ magia: "material_estilhacar", lugar, atingidos: ["vi", "ba"], mudou: m.agora }), f = [um("f1", "vi", false, 1), um("f2", "ba", true, 9)];
  igual("um segundo teste que ainda não chegou segura a cena", resumo(m.le(1.5, [f[0], mae])), NADA);
  m.le(0.1, [...f, mae]);
  const e = m.le(1.1, [...f, mae]).tocar[0].etiquetas!;
  igual("cada um na hora em que os cacos chegam", e.magia!.map((x) => +(x.em + 0.7).toFixed(3)), [3, Math.hypot(3, 3)].map((d) => +chegaOCaco(d).toFixed(3)));
  igual("quem falhou por 7 sangra; quem esquivou leva metade; o jogador vê o dano rolado no PN", e.linhas.map((l, i) => [l.rotulo?.texto, l.rotulo?.numero, e.magia![i].condicao?.texto ?? null]), [["Atingido", 7, "Sangrando"], ["Esquivou", 3, null]]);
  const virou = { ...f[1], desequilibrio: { antes: null, surto: {} }, resposta: resposta(false, 5) } as unknown as ConjuracaoLida;
  const p = m.le(1, [f[0], virou, mae]);
  igual("refeito o teste de um, só ele mostra o novo resultado", [resumo(p), p.tocar[0]?.etiquetas?.linhas.map((l) => [l.alvo.id, l.rotulo?.texto])], [{ ...NADA, toca: ["etiqueta"] }, [["ba", "Atingido"]]]);
}
{ // quem não se vê
  const m = mesa(false); m.le(0, []);
  m.mapa.delete("ke");
  igual("conjurador oculto: a parede sobe sem mostrar de onde", resumo(m.le(0.1, [conj({ lugar: abriga, mudou: m.agora })], [efeito()])), COMECA);
  const g = efeito({ id: "g", magia: "cinetica_barreira_giratoria", em: "ke", lugar: null, pd: null, pdMax: null }), n = mesa(false); n.le(0, [], [g]);
  n.mapa.delete("ke");
  igual("a aura de quem se esconde some com a pessoa", resumo(n.le(1, [], [g])), { ...NADA, tira: ["g"] });
  n.mapa.set("ke", { centro: em(0, 0), raio: 0.4, visto: true });
  igual("e volta com ela, já girando", resumo(n.le(1, [], [g])), { ...NADA, toca: ["pronta"] });
  const q = mesa(false); q.le(0, []); q.mapa.delete("ke");
  const gira = [conj({ id: "f", grupo: "m", tipo: "atingir", magia: "cinetica_barreira_giratoria", para: quem("vi"), teste: "Resistir", testada: "Vigor", resposta: resposta(false), dados: [4], fim: { dano: 4, feito: [], metros: null }, mudou: q.agora } as Partial<ConjuracaoLida>), conj({ magia: "cinetica_barreira_giratoria", atingidos: ["vi"], mudou: q.agora })]; q.le(0.1, gira);
  igual("de quem está oculto, só aparece o que o alvo sofreu", q.le(1.1, gira).tocar.map((x) => [x.magia, x.etiquetas?.linhas[0].rotulo?.texto]), [[null, "Atingido"]]);
  const o = mesa(false); o.mapa.set("vi", { ...o.mapa.get("vi")!, visto: false }); o.le(0, []);
  const c = conj({ magia: "cinetica_estase", para: quem("vi"), teste: "Resistir", testada: "Vigor", resposta: resposta(false), mudou: o.agora } as Partial<ConjuracaoLida>); o.le(0.1, [c]);
  igual("alvo no escuro não ganha etiqueta", o.le(1.1, [c]).tocar.map((x) => x.etiquetas?.linhas[0].rotulo), [null]);
}
{ // Esferas de Impacto
  const { mapa } = mesa(), orbe = efeito({ magia: "cinetica_esferas_de_impacto", em: "ke", lugar: null, esferas: 3 }), t = { grupoId: "g", esferasId: "m", discreta: false, fase: "defesa", encerrada: false, atacante: quem("ke"), alvos: [{ alvo: quem("vi"), disparos: 2 }] } as unknown as Troca;
  const ver = (es: Efeito[], ts: Troca[], ja = false) => orbitasDe(es, [], ts, () => ja, mapa, false).map((o) => [o.n, o.presas.map((x) => x.alvos)]);
  igual("três em volta", ver([orbe], []), [[3, []]]);
  igual("as do ataque esperam apontadas", ver([{ ...orbe, esferas: 1 }], [t]), [[1, [[{ id: "vi", q: 2 }]]]]);
  igual("as últimas também, já sem o efeito", ver([], [t]), [[0, [[{ id: "vi", q: 2 }]]]]);
  igual("depois do ataque, não", ver([], [t], true), []);
  igual("com Discrição, nenhuma aparece", ver([{ ...orbe, discreta: true }], []), []);
}
const rotulos = (p: Passo) => p.tocar.flatMap((x) => x.etiquetas?.linhas.map((l) => `${l.alvo.id}:${l.rotulo?.texto}${l.rotulo?.numero === undefined ? "" : ` ${l.rotulo.numero}`}`) ?? []);
{ // Laplace e Usurpação dentro da ação de alguém
  const naAcao = { tipo: "troca", id: "t" } as const;
  { const m = mesa(); m.le(0, []);
    const c = conj({ magia: "sinaptica_laplace", para: quem("ke"), mudou: m.agora }), vale = efeito({ magia: "sinaptica_laplace", em: "ke", lugar: null, pd: null, pdMax: null });
    m.le(0.1, [c], [vale]); m.le(2, [c], [vale]);
    const antes = conj({ id: "r", magia: "sinaptica_laplace", para: quem("ba"), em: 5, mudou: m.agora, naAcao: { ...naAcao, laplace: { modo: "antecipa", usadoEm: null } } } as Partial<ConjuracaoLida>);
    const p = m.le(0.5, [c, antes], [vale, efeito({ id: "r:antecipa", magia: "sinaptica_laplace", em: "ba", lugar: null, pd: null, pdMax: null, livre: 1 })]), q = m.le(3, [c, antes], [vale, efeito({ id: "r:antecipa", magia: "sinaptica_laplace", em: "ba", lugar: null, pd: null, pdMax: null, livre: 1 })]);
    igual("a Antecipação só avisa a cena do Laplace: nada toca em quem age antes", [resumo(p), p.avisar.map((x) => x.id), resumo(q)], [NADA, ["m"], NADA]);
  }
  { const m = mesa(); m.le(0, []);
    const c = conj({ magia: "sinaptica_usurpacao", teste: "Tecnomagia", testada: "Tecnomagia", para: quem("vi"), resposta: resposta(true), naAcao, mudou: m.agora } as Partial<ConjuracaoLida>);
    igual("a Usurpação que pegou espera o novo alvo", [resumo(m.le(1.5, [c])), resumo(m.le(4, [c]))], [NADA, NADA]);
    const d = { ...c, quem: "ba", mudou: m.agora } as ConjuracaoLida; m.le(0.1, [d]);
    igual("dito o alvo, ela toca", resumo(m.le(1.5, [d])), COMECA);
    igual("e desfeita some", resumo(m.le(1, [{ ...d, desfeita: true }])), { ...NADA, tira: ["m"] });
  }
}
{ // Sináptica e Cognitiva
  for (const [magia, nome] of [["cognitiva_hesitacao", "Hesitação"], ["sinaptica_pacote", "Pacote"], ["sinaptica_isolar", "Isolar"], ["cognitiva_tunel_atencional", "Túnel Atencional"]] as const) for (const passou of [false, true]) {
    const m = mesa(); m.le(0, []);
    const tec = magia !== "cognitiva_hesitacao" && magia !== "cognitiva_tunel_atencional", c = conj({ magia, teste: tec ? "Tecnomagia" : "Vontade", testada: tec ? "Tecnomagia" : "Vontade", para: quem("vi"), resposta: resposta(tec ? !passou : passou), mudou: m.agora } as Partial<ConjuracaoLida>);
    igual(`${nome}: espera um segundo depois do teste`, resumo(m.le(0.1, [c])), NADA);
    const p = m.le(1.1, [c]);
    igual(`${nome} ${passou ? "resistida" : "pega"}`, [resumo(p), rotulos(p)], [COMECA, [`vi:${passou ? "Resistiu" : nome}`]]);
    igual(`${nome} desfeita some`, resumo(m.le(1, [{ ...c, desfeita: true }])), { ...NADA, tira: ["m"] });
  }
  { const m = mesa(); m.le(0, []);
    const c = conj({ magia: "cognitiva_ataque_fantasma", teste: "Vontade", testada: "Vontade", para: quem("vi"), resposta: resposta(true), fim: { dano: 2, feito: [], metros: null }, mudou: m.agora } as Partial<ConjuracaoLida>);
    igual("Ataque Fantasma: a barra espera a cena", m.le(0.1, [c]).seguram, [{ cena: "m", ids: ["vi"] }]);
    igual("quem resiste ainda leva a metade", rotulos(m.le(1.1, [c])), ["vi:Resistiu 2"]); }
  { const m = mesa(); m.le(0, []); // Túnel
    const c = conj({ magia: "cognitiva_tunel_atencional", teste: "Vontade", testada: "Vontade", para: quem("vi"), quem: "ke", resposta: resposta(false), mudou: m.agora } as Partial<ConjuracaoLida>), e = efeito({ magia: "cognitiva_tunel_atencional", lugar: null, em: "vi", pd: null, pdMax: null });
    m.le(0.1, [c], [e]); m.le(1.1, [c], [e]);
    const ataques = [{ de: "ba", para: ["vi"], em: m.agora }];
    igual("quem ataca o alvo do Túnel reaparece", m.le(1, [c], [e], "s", { ataques }).avisar, [{ id: "m", chave: `${VOLTA}ba`, antigo: false }]);
    igual("uma vez só", m.le(1, [c], [e], "s", { ataques }).avisar, []);
    const p = m.le(1, [c], [e]);
    igual("ataque desfeito: volta a esmaecer, sem conjurar de novo", [p.tirar, p.tocar.map((x) => x.pronta)], [["m"], [true]]);
    m.mapa.delete("vi");
    igual("o alvo saiu da vista: o Túnel vai junto", m.le(1, [c], [e]).tirar, ["m"]); }
  { const m = mesa(); m.le(0, []); // Muralha
    const e = efeito({ id: "mu", magia: "cognitiva_muralha_mental", lugar: null, em: "ke", de: "ke", pd: null, pdMax: null }), c = conj({ id: "mu", magia: "cognitiva_muralha_mental", para: quem("ke"), mudou: m.agora });
    igual("a Muralha mostra o nome em quem recebe", rotulos(m.le(0.1, [c], [e])), ["ke:Muralha Mental"]);
    igual("gasta, espera o teste repetido", m.le(1, [c], []).tocar.length, 0);
    const r = conj({ id: "r", tipo: "repetir", magia: "cognitiva_hesitacao", de: quem("vi"), para: quem("ke"), fim: null, mudou: m.agora });
    igual("o golpe toca com o teste repetido", m.le(1, [c, r], []).tocar.map((x) => x.id), ["mu:golpe"]);
    igual("e uma vez só", m.le(1, [c, r], []).tocar, []); }
  { const m = mesa(); m.le(0, []); // Último Ciclo
    const e = efeito({ magia: "sinaptica_ultimo_ciclo", lugar: null, em: "vi", pd: null, pdMax: null }), c = conj({ magia: "sinaptica_ultimo_ciclo", para: quem("vi"), mudou: m.agora });
    m.le(0.1, [c], [e]);
    const p = m.le(5, [c], []);
    igual("a última ação acaba: a máquina para", [p.acabar, rotulos(p)], [["m"], ["vi:Inativa"]]);
    const q = mesa(); q.le(0, []); q.le(0.1, [{ ...c, mudou: q.agora }], [e]);
    const d = q.le(1, [{ ...c, mudou: q.agora, desfeita: true }], []);
    igual("desfeito, não diz que parou", [d.tirar, rotulos(d)], [["m"], []]); }
  { // Enlace
    const marca = { c: em(5, 3), token: "ba", giro: 180 }, e = (id: string, em: string, mais: Partial<Efeito> = {}) => efeito({ id, magia: "sinaptica_enlace", lugar: null, em, pd: null, pdMax: null, ...mais }), jogador = { doJogador: () => true };
    const m = mesa(false); m.le(0, []);
    const c = conj({ magia: "sinaptica_enlace", juntos: ["ke", "vi"], mudou: m.agora } as Partial<ConjuracaoLida>);
    const p = m.le(0.1, [c], [e("m", "ke"), e("m:1", "vi")], "s", jogador);
    igual("o Enlace toca uma vez para todos", [resumo(p), rotulos(p)], [COMECA, ["ke:Enlace", "vi:Enlace"]]);
    const posto = m.le(3, [c], [e("m", "ke", { feito: true, marca }), e("m:1", "vi")], "s", jogador), id = posto.tocar[0]?.id;
    igual("o marcador posto começa agora", posto.tocar.map((x) => x.pronta), [false]);
    igual("tirado, sai", m.le(1, [c], [e("m", "ke"), e("m:1", "vi")], "s", jogador).acabar, [id]);
    const tarde = mesa(false);
    igual("quem chega depois já o vê pronto", tarde.le(0, [c], [e("m", "ke", { feito: true, marca })], "s", jogador).tocar.map((x) => x.pronta), [true]);
    igual("o de um PN, só o narrador vê", [mesa(false), mesa(true)].map((q) => q.le(0, [c], [e("m", "ke", { feito: true, marca })], "s", { doJogador: () => false }).tocar.length), [0, 1]); }
  { const m = mesa(); m.le(0, []);
    const c = conj({ magia: "sinaptica_ruido", discreta: true, lugar: { c: em(5, 0), forma: "circulo", tam: 5 }, mudou: m.agora } as Partial<ConjuracaoLida>);
    igual("com Discrição, nada toca", resumo(m.le(1, [c], [efeito({ magia: "sinaptica_ruido", discreta: true, lugar: c.lugar })])), NADA); }
}
{ // nível 3 ou mais
  const feita = (id: string, magia: string, alvo: string, passou: boolean, agora: number, mais = {}) => conj({ id, grupo: "m", tipo: "atingir", magia, para: quem(alvo), teste: "Vontade", testada: "Vontade", resposta: resposta(passou), mudou: agora, ...mais } as Partial<ConjuracaoLida>);
  const em1 = (magia: string, id: string, alvo: string, mais: Partial<Efeito> = {}) => efeito({ id, magia, lugar: null, em: alvo, pd: null, pdMax: null, ...mais });
  { const m = mesa(); m.le(0, []); // Manada
    const mae = conj({ magia: "cognitiva_manada", quem: "ke", escolha: 0, atingidos: ["vi", "ba"], mudou: m.agora } as Partial<ConjuracaoLida>), fs = [feita("f1", "cognitiva_manada", "vi", false, m.agora), feita("f2", "cognitiva_manada", "ba", false, m.agora)];
    const es = [em1("cognitiva_manada", "m:vi", "vi", { quem: "ke" }), em1("cognitiva_manada", "m:ba", "ba", { quem: "ke" })];
    igual("Manada: espera um segundo depois do último teste", resumo(m.le(0.1, [mae, ...fs], es)), NADA);
    igual("e toca uma vez para todos", resumo(m.le(1.1, [mae, ...fs], es)), COMECA);
    const dano = conj({ id: "s", tipo: "sofrer", magia: "cognitiva_manada", origem: "m:vi", para: quem("vi"), fim: { dano: 3, feito: [], metros: null }, mudou: m.agora } as Partial<ConjuracaoLida>);
    igual("o dano do impulso sacode quem sofreu", m.le(1, [mae, ...fs, dano], es).avisar.map((a) => a.chave), ["bate:vi"]);
    igual("um se livrou: só ele sai", (({ avisar, acabar }) => [avisar.map((a) => a.chave), acabar])(m.le(1, [mae, ...fs, dano], [es[1]])), [["fim:vi"], []]);
    igual("o último se livrou: a cena acaba", m.le(1, [mae, ...fs, dano], []).acabar, ["m"]);
    igual("quem abre no meio vê pronta", resumo(mesa().le(0, [], es)).toca, ["pronta"]); }
  { const m = mesa(); m.le(0, []); // Nublar
    const mae = conj({ magia: "cognitiva_nublar", juntos: ["ke", "ba"], mudou: m.agora } as Partial<ConjuracaoLida>), aura = em1("cognitiva_nublar", "m", "ke", { gente: ["ke", "ba"] });
    m.le(0.1, [mae], [aura]);
    igual("Nublar: quem se revela volta a aparecer", m.le(3, [mae], [{ ...aura, gente: ["ke"] }]).avisar.map((a) => a.chave), ["sai:ba"]);
    igual("protegido de novo, some outra vez", m.le(1, [mae], [aura]).avisar.map((a) => a.chave), ["entra:ba"]);
    igual("desfeito, some na hora", m.le(1, [{ ...mae, desfeita: true }], []).tirar, ["m"]); }
  { const m = mesa(); m.le(0, []); // Véu
    const c = conj({ magia: "cognitiva_veu", juntos: ["ke", "vi"], mudou: m.agora } as Partial<ConjuracaoLida>), es = [em1("cognitiva_veu", "m", "ke"), em1("cognitiva_veu", "m:1", "vi")];
    igual("o Véu toca uma vez para todos", resumo(m.le(0.1, [c], es)), COMECA);
    const golpe = conj({ id: "g", magia: "cognitiva_hesitacao", para: quem("vi"), sentem: ["ke"], resposta: resposta(false), teste: "Vontade", testada: "Vontade", mudou: m.agora } as Partial<ConjuracaoLida>);
    igual("os outros sentem o golpe em um deles", m.le(1, [c, golpe], es).avisar.map((a) => a.chave), ["bate:vi"]); }
  { const m = mesa(); m.le(0, []); // Assombrar
    const c = conj({ magia: "cognitiva_assombrar", para: quem("vi"), teste: "Vontade", testada: "Vontade", resposta: resposta(false), fim: { dano: 3, feito: [], metros: null }, mudou: m.agora } as Partial<ConjuracaoLida>), e = em1("cognitiva_assombrar", "m", "vi");
    m.le(0.1, [c], [e]); m.le(1.1, [c], [e]);
    const com = { ...e, susto: { rodada: 1, rumo: 90, resposta: null } } as Efeito;
    igual("a direção escolhida move a sombra, uma vez", [m.le(1, [c], [com]).avisar.length, m.le(1, [c], [com]).avisar.length], [1, 0]); }
}
{ // todas, do começo ao fim, com e sem hora para acabar
  let defeito = "";
  const cor = /NaN|Infinity|undefined/, olhar = (onde: string, x: unknown[]) => { if (!defeito && x.some((v) => (typeof v === "number" && !Number.isFinite(v)) || (typeof v === "string" && cor.test(v)))) defeito = `${onde}(${x.map(String).join()})`; };
  const tela = (): G => { const guardado: Record<string, unknown> = { globalAlpha: 1, canvas: { width: 900, height: 700 } }; const grad = { setTransform: () => undefined, addColorStop: (...x: unknown[]) => olhar("addColorStop", x) }; return new Proxy(guardado, { get: (o, k) => (k in o ? o[k as string] : (...x: unknown[]) => { olhar(String(k), x); return /^create.*Gradient|createPattern/.test(String(k)) ? grad : k === "createImageData" ? { data: new Uint8ClampedArray((x[0] as number) * (x[1] as number) * 4) } : k === "getTransform" ? { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } : undefined; }), set: (o, k, v) => { olhar(String(k), [v]); o[k as string] = v; return true; } }) as unknown as G; };
  const folha = () => ({ width: 1, height: 1, getContext: tela });
  Object.assign(globalThis, { document: { createElement: folha }, Path2D: class { constructor() { return tela() as never; } }, DOMMatrix: class { constructor() { return tela() as never; } } });
  const p = (id: string, x: number, y: number): Pessoa => ({ id, em: [x, y], raio: 0.4356 }), a = p("a", 0, 0), b = p("b", 5, 0), c = p("c", 5, 2), paredes = [[7, -4, 7, 4]] as const;
  const todas: Record<string, Magia> = {
    barreira: barreira({ de: a, forma: { a: [3, -2], b: [3, 2] } }), domo: barreira({ de: null, forma: { centro: [3, 0], raio: 2 } }), estilhacar: estilhacar({ de: a, fonte: [2, 0], rumo: 0, alvos: [{ quem: b, pega: true }, { quem: c, pega: false }], paredes }),
    esporos: esporos({ de: a, centro: [5, 1], ofuscados: [b], paredes }), estase: estase({ de: a, alvo: b }), "estase resistida": estase({ de: null, alvo: b, resistiu: true }), giratoria: giratoria({ de: a, empurrados: [{ quem: b, ate: [6, 0] }] }),
    troca: troca({ de: a, a: b, b: c, resistiu: false }), "troca resistida": troca({ de: null, a: b, b: c, resistiu: true }), parede: enterrada({ de: a, alvo: b, ate: [6.5, 0], parede: true, resistiu: false }), chao: enterrada({ de: a, alvo: b, ate: null, parede: false, resistiu: false }), "enterrada resistida": enterrada({ de: a, alvo: b, ate: null, parede: false, resistiu: true }),
    ...Object.fromEntries((["bloco", "coluna", "degraus", "rampa", "superficie"] as const).map((forma) => [forma, crioforma({ de: a, forma, centro: [3, 0], giro: 0.4 })])), alta: saturacao({ de: a, centro: [3, 0], alta: true }), fantasma: fantasma({ de: a, alvo: b }), hesitacao: hesitacao({ de: null, alvo: b }), tunel: tunel({ de: a, alvo: b, foco: "c" }), "tunel sem foco": tunel({ de: a, alvo: b, foco: null }), muralha: muralha({ de: a, alvo: b }), "muralha usada": muralhaUsada({ de: c, alvo: b }),
    ruido: ruidoso({ de: a, centro: [5, 0], raio: 5, pol: null }), "ruido cortado": ruidoso({ de: null, centro: [5, 0], raio: 5, pol: [[1, -3], [7, -3], [7, 3], [1, 3]] }), isolar: isolar({ de: a, alvo: b, fontes: [[7, 2], [3, -2]] }), "isolar sem fonte": isolar({ de: a, alvo: b, fontes: [] }), pacote: pacote({ de: a, alvo: b }), "ultimo ciclo": ultimoCiclo({ de: a, alvo: b }),
    enlace: enlace({ de: a, gente: [a, b] }), marcador: marcador({ quem: "a", gente: [a, b], em: [6, 2], alvo: c, giro: 1 }), "marcador sem ninguem": marcador({ quem: "a", gente: [a], em: [6, 2], alvo: null, giro: 0 }), "sinaptica resistida": resistida({ de: a, alvo: b, vertente: "sinaptica" }), "cognitiva resistida": resistida({ de: null, alvo: b, vertente: "cognitiva" }), baixa: saturacao({ de: null, centro: [3, 0], raio: 3, alta: false }),
    grito: grito({ de: a, alvos: [{ quem: b, pega: true }, { quem: c, pega: false }] }), assombrar: assombrar({ de: a, alvo: b }), gaiola: gaiola({ de: a, alvo: b }), marionete: marionete({ de: a, alvo: b }), comando: comando({ de: a, alvos: [{ quem: b, pega: true }] }),
    atracao: manada({ de: a, fonte: a, alvos: [{ quem: b, pega: true }, { quem: c, pega: false }], medo: false }), medo: manada({ de: null, fonte: null, alvos: [{ quem: b, pega: true }], medo: true }), veu: veu({ de: a, alvos: [a, b] }), nublar: nublar({ de: a, raio: 3, protegidos: [a, b], pegos: [{ quem: c, pega: true }] }), "nublar sem quem conjurou": nublar({ de: null, raio: 3, protegidos: [b], pegos: [] }),
    blackout: blackout({ de: a, centro: [5, 0], raio: 15, aparelhos: [[7, 2], [60, 0]] }), usurpacao: usurpacao({ de: a, alvo: { ...b, maquina: true }, novo: c }), "usurpacao sem alvo novo": usurpacao({ de: null, alvo: b, novo: null }), laplace: laplace({ de: a }), redline: redline({ de: a, alvo: { ...b, maquina: true } }),
  };
  const ruins: string[] = [];
  for (const [nome, m] of Object.entries(todas)) for (const fim of m.dura === undefined ? [Infinity, 6] : [Infinity]) for (const golpes of [[], [4], [-1e6]]) {
    defeito = "";
    const gente = [a, b, c], onde = (id: string): Pt | null => gente.find((q) => q.id === id)?.em ?? null, ate = m.dura ?? (fim === 6 ? 6 + m.saida : 8);
    for (let t = m.inicio; t <= ate && !defeito; t += 0.09) {
      const S = { t, fim, golpes, px: 1 / 40, K: 80, chao: tela(), cima: tela(), corpo: onde, lugar: onde, gente: () => gente, avisos: new Map([[`${VOLTA}a`, 4], ["fim:b", 5], ["bate:b", 4], ["sai:b", 4], ["entra:c", 5], [chaveDoSusto(1, 1), 3], [chaveDoSusto(2, 4), 4.5], ["antecipa:b", 4], [chaveDoEvitado("x", "a", [5, 0], [0, 0]), 4]]), rumo: () => 0.5, folha: () => ({ cv: folha(), m: 0.8 }), foto: () => ({ cv: folha(), x: 0, y: 0, K: 80 }) } as unknown as Quadro;
      try { m.pinta(S); m.corpos?.(S).forEach((q) => olhar("corpo", [q.dx, q.dy, q.esc, q.rot, q.alt, q.alfa, q.alfaDaBarra, q.cinza, q.vira].filter((v) => v !== undefined))); olhar("caixa", Object.values(m.caixa(S) satisfies Caixa)); } catch (e) { defeito ||= String(e); }
      if (defeito) ruins.push(`${nome}, fim ${fim}, golpes ${golpes}: ${defeito} em ${t.toFixed(2)}`);
    }
  }
  igual("nenhuma magia pinta com número quebrado", ruins, []);
}
console.log(falhas ? `\n${falhas} de ${total} falharam` : `\n${total} testes ok`);
if (falhas) process.exit(1);
