/**
 * Do registro da mesa à animação: quais ataques tocam agora e como é a cena
 * de cada um para quem olha. Puro — quem sabe onde cada token está é o
 * `Contexto`, e quem desenha é o `pintorDoCombate`.
 */

import { TAMANHOS, type TamanhoCriatura } from "@/lib/vtt/hex";
import { BODY_REGION_LABELS, resolveMarginBand } from "../../../../lib/character/attack";
import type { PontoAxial } from "../../dominio/escalaMapa";
import { ondeAVistaPara, type Segmento } from "../../dominio/visao";
import { deMetros, emMetros, type PM } from "../area";
import { type ObjetoDaCena, objetoEntre } from "../cobertura";
import { type ConjuracaoLida, faseDe, funcionou } from "../conjuracao";
import { CONDICAO_DA_PROPRIEDADE, condicoesDe } from "../criticos";
import { type AlvoDaTroca, COBERTURA_TOTAL, RESISTIR, type Troca } from "../troca";
import { cenaDaArma, pecaDe } from "./armas";
import { type DaMesa, familiaDaTroca } from "./familias/qual";
import { VELADA, derrubam } from "../familias";
import type { CriticoNaCena } from "./criticos";
import { ELEMENTOS } from "./magias/rajadas";
import { type CenaDeAtaque, type Corpo, type Desfecho, entre, type LinhaDeAtaque, mais, ROTULOS, type Rotulo, RT, rumo } from "./motor";

const M = Math.sqrt(3);

/** Um token na cena, para quem olha. `visto: false` = está no escuro. */
export interface NoMapa { centro: PontoAxial; /** Do centro ao contorno do desenho, em metros. */ raio: number; visto: boolean; /** Onde ficam os olhos no retrato, em raios. */ olhos?: readonly [number, number]; maquina?: true }
export interface Contexto extends DaMesa {
  /** Quem não aparece aqui está oculto ou saiu da cena: não se mostra nem de onde veio. */
  mapa: ReadonlyMap<string, NoMapa>;
  objetos: readonly ObjetoDaCena[];
  paredes: readonly Segmento[];
  /** Quem olha é o narrador, que sabe quanto a armadura de um PN segurou. */ narrador?: boolean;
  /** Onde o alvo estava quando foi atacado: o Sobressalto tira a pessoa do lugar. */
  antes: (workflowId: string) => PontoAxial | null;
  /** Os testes de Vigor do sucesso crítico, pelo id. */ testes?: Testes;
}
export type Testes = ReadonlyMap<string, ConjuracaoLida>;

/** Do centro ao contorno do token no mapa, em metros. A moldura da ficha passa do disco. */
export const raioDoDesenho = (tamanho: TamanhoCriatura, moldura: boolean): number => (0.82 * TAMANHOS[tamanho].escala * (moldura ? 1.2 : 1)) / M;

/** Do centro da célula à face do objeto. */
const FACE = 0.37;
/** Passado este tempo, o ataque já é assunto velho e não toca mais. */
const VELHO_MS = 15_000;

// ── O que tocar ─────────────────────────────────────────────────────

/** A palavra é a da faixa, e quem foi atingido diz onde; a esquiva só se vê quando a pessoa gastou a Reação. */
export function desfechoDe(a: AlvoDaTroca): { fim: Desfecho; rotulo: Rotulo } {
  const e = (fim: keyof typeof ROTULOS) => ({ fim, rotulo: ROTULOS[fim] }), nome = a.defesa?.nome ?? "";
  if (a.acertou) return a.regiao ? { fim: "acerta", rotulo: { ...ROTULOS.acerta, texto: `Atingido (${BODY_REGION_LABELS[a.regiao]})` } } : e("acerta");
  if (a.bloqueou) return e("bloqueia");
  // Errou por pouco e ficou no escudo de quem se defendia.
  if (a.naCobertura && !a.naCobertura.id) return { fim: "bloqueia", rotulo: { ...ROTULOS.cobre, icone: "escudo" } };
  if (a.naCobertura || nome === COBERTURA_TOTAL) return e("cobre");
  if (nome.startsWith("Defletir")) return { fim: "desvia", rotulo: ROTULOS.erra };
  if (nome === "Sobressalto") return { fim: "esquiva", rotulo: ROTULOS.erra };
  if (nome === RESISTIR) return { fim: "erra", rotulo: { ...ROTULOS.bloqueia, texto: "Resistiu" } };
  if (a.defesa?.tipo === "aparar") return e("apara");
  return e(a.defesa?.tipo === "esquivar" && a.defesa.reacao ? "esquiva" : "erra");
}

/** Este ataque tem desenho no mapa: com o Surto de Discrição, ou sem o PA que o Pacote cobrou, não. */
export const temCena = (t: Troca): boolean => !t.discreta && !t.engasgou;

/** Do fim do ataque à cena: o tempo de ler o número na faixa e olhar para o mapa. */
export const ESPERA_MS = 1000;
/** O dano rolado só entra na conta pela tela do narrador. Se ela está aberta mas não responde, a cena não espera mais que isto (se há teste de Vigor por vir, `TESTE_MS`). */
export const APLICAR_MS = 6000;
/** O dano chega avisando que há um teste de Vigor, e o teste chega logo atrás: até lá, a cena espera por ele. */
export const TESTE_MS = 12_000;
export interface NaMesa { /** A tela do narrador está aberta. */ narrador: boolean; /** Alguém decide se usa uma habilidade antes de o dano entrar. */ decidindo: (a: AlvoDaTroca) => boolean; testes?: Testes }

const testesDe = (t: Troca, testes?: Testes): ConjuracaoLida[] => t.alvos.flatMap((a) => (a.doCritico?.testes ?? []).flatMap((x) => testes?.get(x.id) ?? []));
/** O teste de Vigor do Atordoamento ou do Desarme ainda corre: a cena mostra como ele acabou. */
const emTeste = (t: Troca, testes?: Testes): boolean => testesDe(t, testes).some((c) => { const f = faseDe(c); return f !== "fim" && f !== "cancelada" && f !== "encerrada"; });
const faltaTeste = (t: Troca, testes?: Testes): boolean => t.alvos.some((a) => (a.doCritico?.testes ?? []).some((x) => !testes?.has(x.id)));
const pedeTeste = (a: AlvoDaTroca): boolean => a.propriedades.some((x) => x === "atordoamento" || x === "desarme");
/** O Empurrão entra logo depois do dano, pela tela do narrador. */
export const faltaEmpurrar = (a: AlvoDaTroca): boolean => a.propriedades.includes("empurrao") && !a.empurrao;
/** Quando o ataque mudou pela última vez, contando os testes dele. */
const mudouDe = (t: Troca, testes?: Testes): number => Math.max(t.mudou, ...testesDe(t, testes).map((c) => c.mudou));

/** Quanto falta para a cena, ou `null` enquanto alguém ainda tem o que fazer. Quem errou e atacou de novo ficou com o dado que saiu. */
function esperaDe(t: Troca, trocas: readonly Troca[], mesa: NaMesa): number | null {
  // O teste de Vigor só existe depois que o dano entra: com a conexão lenta, a cena não pode sair antes dele.
  if (t.fase === "dano") return t.alvos.some((a) => a.fase === "dano" && mesa.decidindo(a)) ? null : !mesa.narrador ? ESPERA_MS : t.alvos.some(pedeTeste) ? TESTE_MS : APLICAR_MS;
  const largou = t.fase === "sobrecarga" && trocas.some((x) => x.em > t.em && x.fase !== "cancelada" && x.atacante.tokenId === t.atacante.tokenId);
  if (t.fase !== "fim" && !largou) return null;
  if (emTeste(t, mesa.testes)) return null;
  if (faltaTeste(t, mesa.testes)) return TESTE_MS;
  return mesa.narrador && t.alvos.some((a) => a.aplicado && faltaEmpurrar(a)) ? APLICAR_MS : ESPERA_MS;
}
const resultadoDe = (t: Troca): string => t.alvos.map((a) => `${a.chave}:${desfechoDe(a).fim}:${a.defesa?.por?.tokenId ?? ""}`).join("|");

/**
 * Lê o registro e diz o que tocar agora, o que tirar da tela e daqui a quanto
 * ler de novo. Um ataque toca depois que acaba; o que tinha acabado ao abrir a
 * cena não toca. Reaberto pelo narrador, sai da tela e toca de novo no fim.
 */
export function criarRoteiro() {
  let cena: string | null | undefined, atraso = Infinity;
  const tocadas = new Map<string, string>(), prontas = new Map<string, { r: string; fase: Troca["fase"]; espera: number; em: number }>();
  return (trocas: readonly Troca[], sceneId: string | null, agora: number, mesa: NaMesa): { tocar: Troca[]; tirar: string[]; /** Com dano ainda por mostrar. */ pesam: Troca[]; /** Já teve a vez dele, ou é de antes de a cena abrir. */ ja: (grupoId: string) => boolean; volta: number | null } => {
    const primeira = cena !== sceneId, tocar: Troca[] = [], tirar: string[] = [];
    if (primeira) { cena = sceneId; tocadas.clear(); prontas.clear(); }
    // O relógio desta máquina pode estar errado: a idade conta a partir do registro que chegou mais depressa.
    for (const t of trocas) atraso = Math.min(atraso, agora - t.mudou);
    for (const lida of trocas) {
      // Quem o narrador encerrou não tem resultado para mostrar; os outros alvos do mesmo golpe, sim.
      const t = lida.encerrada ? { ...lida, alvos: lida.alvos.filter((a) => !a.encerrado) } : lida;
      const id = t.grupoId, r = resultadoDe(t), desfeito = t.alvos.some((a) => a.aplicado?.desfeito), espera = esperaDe(t, trocas, mesa);
      if (t.fase === "cancelada" || desfeito || !t.alvos.length) {
        tirar.push(id); prontas.delete(id);
        if (desfeito) tocadas.set(id, r); else tocadas.delete(id);
        continue;
      }
      // O que já tocou no dano rolado não repete quando ele entra na conta, nem se abrir um Ferimento.
      if (tocadas.get(id) === r && (espera !== null || t.fase === "dano" || t.fase === "ferimento" || emTeste(t, mesa.testes))) continue;
      if (espera === null) { prontas.delete(id); if (tocadas.delete(id)) tirar.push(id); continue; }
      const p = prontas.get(id);
      if (!p && (primeira || agora - mudouDe(t, mesa.testes) - atraso > VELHO_MS)) { tocadas.set(id, r); continue; }
      const em = p && p.r === r && p.fase === t.fase && p.espera === espera ? p.em : agora + espera;
      if (em > agora) { prontas.set(id, { r, fase: t.fase, espera, em }); continue; }
      prontas.delete(id); tocadas.set(id, r); tocar.unshift(t);
    }
    return {
      tocar, tirar, ja: (id) => tocadas.has(id), volta: prontas.size ? Math.min(...[...prontas.values()].map((x) => x.em)) - agora : null,
      pesam: trocas.filter((t) => t.fase !== "cancelada" && !tocadas.has(t.grupoId) && t.alvos.some((a) => a.fase === "dano" || a.aplicado)),
    };
  };
}

// ── Como é a cena ───────────────────────────────────────────────────

const mundo = (p: PM) => ({ x: p.x * M, y: p.y * M });
/** Onde a reta bate numa parede; sem parede, o fim dela. */
export function ateAParede(paredes: readonly Segmento[]) {
  return (de: PM, ate: PM): PM => { const b = ondeAVistaPara(mundo(de), mundo(ate), paredes); return b ? { x: b.ponto.x / M, y: b.ponto.y / M } : ate; };
}

/** O tiro passa por cima, longe da barra; a esquiva sai por baixo, longe da etiqueta. Troca se só daquele lado houver alguém ou parede. */
function ladoDe(origem: PM, alvo: Corpo, fim: Desfecho, c: Contexto): 1 | -1 {
  const u = rumo(origem, alvo.em), n = { x: -u.y, y: u.x }, sai = fim === "esquiva";
  const melhor: 1 | -1 = Math.abs(n.y) < 0.35 || (sai ? n.y > 0 : n.y < 0) ? 1 : -1, ate = ateAParede(c.paredes);
  const livre = (lado: 1 | -1) => {
    const p = mais(alvo.em, n, lado * (sai ? 1.2 * RT : alvo.raio + RT / 2)), folga = sai ? alvo.raio * 0.9 : 0.1;
    if (ate(alvo.em, p) !== p) return false;
    for (const [id, o] of c.mapa) if (id !== alvo.id && o.visto && entre(emMetros(o.centro), p) < o.raio + folga) return false;
    return true;
  };
  return !livre(melhor) && livre(-melhor as 1 | -1) ? (-melhor as 1 | -1) : melhor;
}

/** Onde a cobertura segura o golpe: na face do objeto, na parede ou logo à frente do alvo. */
function coberturaDe(a: AlvoDaTroca, origem: PM, alvo: Corpo, c: Contexto): NonNullable<LinhaDeAtaque["cobertura"]> {
  const L = entre(origem, alvo.em), u = rumo(origem, alvo.em);
  const o = a.naCobertura?.id ? c.objetos.find((x) => x.id === a.naCobertura!.id) : objetoEntre(deMetros(origem), deMetros(alvo.em), c.objetos);
  if (o) {
    // A primeira célula dele no caminho; fora do caminho, a mais perto.
    const cel = o.pontos.map((q) => { const p = emMetros(q), t = (p.x - origem.x) * u.x + (p.y - origem.y) * u.y; return { t, d: Math.hypot(origem.x + u.x * t - p.x, origem.y + u.y * t - p.y) }; }).filter((x) => x.t > 0 && x.t < L + FACE);
    const perto = cel.filter((x) => x.d < 0.62).sort((x, y) => x.t - y.t)[0] ?? cel.sort((x, y) => x.d - y.d)[0];
    if (perto) return { ponto: mais(origem, u, Math.max(0.2, perto.t - Math.sqrt(Math.max(0, FACE * FACE - perto.d * perto.d)))), objeto: o.id };
  }
  const parede = ateAParede(c.paredes)(origem, alvo.em);
  return { ponto: parede !== alvo.em ? parede : mais(alvo.em, u, -Math.min(1, L / 2)), objeto: null };
}

/** O que saiu da vida. Do PN, só o narrador sabe: para os outros, vale o que foi rolado. */
export function danoDe(a: AlvoDaTroca, narrador: boolean): number | undefined {
  if (!a.acertou || a.bloqueou) return undefined;
  return (a.aplicado && (narrador || !a.alvo.pn) ? a.aplicado.final : a.dano) ?? undefined;
}

const NOMES: Record<string, string> = { atordoado: "Atordoado", cego: "Cego", contundido: "Contundido", ofuscado: "Ofuscado", queimando: "Queimando", sangrando: "Sangrando" };
/** O que o sucesso crítico fez de verdade: quem passou no teste não fica Atordoado nem solta nada. Antes de o dano entrar na conta, vale o que é certo. */
export function criticoDe(a: AlvoDaTroca, testes?: Testes): CriticoNaCena | null {
  if (!a.critico) return null;
  const feitos = a.doCritico, valeu = (faz: "atordoamento" | "desarme") => (feitos?.testes ?? []).flatMap((x) => (x.faz === faz ? testes?.get(x.id) ?? [] : [])).find((c) => c.fim && !c.desfeita && funcionou(c)) ?? null;
  const tonto = valeu("atordoamento"), solto = valeu("desarme")?.solto ?? null, empurra = a.empurrao && a.empurrao.metros > 0 ? emMetros(a.empurrao.para) : null, causou = a.aplicado ? feitos?.condicoes ?? [] : condicoesDe(a.propriedades).map((slug) => ({ slug }));
  const slugs = [...causou.map((c) => c.slug), ...(tonto ? ["atordoado"] : [])];
  return {
    efeitos: a.propriedades.filter((x) => (x === "precisao" ? true : x === "empurrao" ? !!empurra : x === "atordoamento" ? !!tonto : x === "desarme" ? !!solto : causou.some((c) => c.slug === CONDICAO_DA_PROPRIEDADE[x] || (x === "ofuscamento" && c.slug === "cego")))),
    empurra, cai: solto && emMetros(solto.para),
    condicao: slugs.length ? { slug: slugs[0], texto: slugs.map((s) => NOMES[s] ?? s).join(" e ") } : null,
  };
}

/** `null`: esta pessoa não vê nada deste ataque. */
export function cenaDaTroca(troca: Troca, c: Contexto): CenaDeAtaque | null {
  // O Disparo Velado só diz a arma a quem pode saber.
  const real = troca.armaUsada?.slug === VELADA ? c.velada?.(troca.grupoId) : null, t = real ? { ...troca, armaUsada: real } : troca;
  if (!temCena(t)) return null;
  const corpo = (id: string): (Corpo & { visto: boolean }) | null => { const l = c.mapa.get(id); return l ? { id, em: emMetros(l.centro), raio: l.raio, visto: l.visto } : null; };
  const de = corpo(t.atacante.tokenId), quina = t.quique && !t.corpoACorpo ? emMetros(t.quique.ponto) : null;
  // O segundo impacto da Trajetória Serpentina sai de quem levou o primeiro; os ataques antigos não dizem quem foi.
  const primeiro = t.alvos.find((a) => !a.habilidade?.desvioDe), meio = primeiro ? corpo(primeiro.alvo.tokenId) : null;
  const linhas = t.alvos.flatMap((a): LinhaDeAtaque[] => {
    const { fim, rotulo } = desfechoDe(a), numero = danoDe(a, c.narrador === true), agora = corpo((a.bloqueou && a.defesa?.por ? a.defesa.por : a.alvo).tokenId);
    if (!agora) return [];
    const saiu = a.defesa?.nome === "Sobressalto" ? c.antes(a.workflowId) : null, critico = fim === "acerta" ? criticoDe(a, c.testes) : null;
    // Empurrado, ele leva o golpe onde estava e sai dali.
    const alvo = saiu ? { ...agora, em: emMetros(saiu) } : critico?.empurra ? { ...agora, em: emMetros(a.empurrao!.de) } : agora;
    const vemDe = a.habilidade?.desvioDe && de ? corpo(a.habilidade.origens?.[0]?.tokenId ?? "") ?? meio : null, origem = vemDe?.em ?? quina ?? de?.em ?? alvo.em;
    return [{
      alvo, fim, disparos: Math.max(1, a.disparos), lado: ladoDe(origem, alvo, fim, c), rotulo: !agora.visto ? null : numero === undefined ? rotulo : { ...rotulo, numero }, quina: vemDe ? null : quina, vemDe, fica: fim === "acerta" && derruba(a) ? { slug: "caido", texto: "Caído" } : null,
      cobertura: fim === "cobre" ? coberturaDe(a, origem, alvo, c) : null, parado: !agora.visto || !!saiu, apara: fim === "apara" ? pecaDe(a.defesa?.arma) : null, critico,
    }];
  });
  if (!linhas.length || (!de && linhas.every((l) => !l.rotulo))) return null;
  // Rajada em vários: de um lado ao outro, sem pular.
  if (de && linhas.length > 1 && !linhas.some((l) => l.vemDe)) {
    const ang = (l: LinhaDeAtaque) => Math.atan2(l.alvo.em.y - de.em.y, l.alvo.em.x - de.em.x), meio = Math.atan2(linhas.reduce((s, l) => s + Math.sin(ang(l)), 0), linhas.reduce((s, l) => s + Math.cos(ang(l)), 0));
    const doMeio = (l: LinhaDeAtaque) => Math.atan2(Math.sin(ang(l) - meio), Math.cos(ang(l) - meio));
    linhas.sort((x, y) => doMeio(x) - doMeio(y));
  }
  const arma = t.esferasId ? "esfera" : t.elemento !== null ? ELEMENTOS[t.elemento] ?? null : cenaDaArma(t.armaUsada, t.corpoACorpo), quem = de && linhas.every((l) => l.alvo.id !== de.id) ? de : null, partiu = linhas.find((l) => l.cobertura?.objeto && c.objetos.some((o) => o.id === l.cobertura!.objeto && o.pd === 0));
  const familia = quem ? familiaDaTroca(t, { metros: entre(quem.em, linhas[0].alvo.em), comum: arma === "flecha" || !t.armaUsada?.flecha, parte: partiu?.cobertura?.ponto ?? null, cargas: c.cargas, pulso: c.pulso }) : null;
  return { id: t.grupoId, golpe: t.corpoACorpo, de: quem, linhas, arma, familia };
}
/** O Uppercut Propulsado e o Impacto Sísmico derrubam com sucesso padrão ou crítico. */
const derruba = (a: AlvoDaTroca): boolean => { const f = a.margem === null ? null : resolveMarginBand(a.margem).band; return !!a.habilidade && derrubam(a.habilidade.escolhas) && (f === "standard" || f === "critical"); };
