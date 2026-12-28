/**
 * Do registro e dos efeitos às magias do mapa: qual começa agora, qual acaba,
 * qual some e quem espera por ela. Puro, como o `roteiro` dos ataques. A cena
 * toca quando ninguém tem mais nada a escolher; o que dura fica até o efeito
 * sair da trilha.
 */

import type { PontoAxial } from "../../../dominio/escalaMapa";
import type { Segmento } from "../../../dominio/visao";
import { emMetros } from "../../area";
import { type ConjuracaoLida, danoDoGolpe, faseDe, funcionou, margemDaFalha, trocou } from "../../conjuracao";
import { dentroDoLugar, type Efeito, type Lugar } from "../../efeitos";
import { BARREIRA, ESFERAS, magiaDoCombate, TROCA } from "../../magias";
import type { Troca } from "../../troca";
import type { CenaDeAtaque, Rotulo } from "../motor";
import { APLICAR_MS, ESPERA_MS, type NoMapa, TESTE_MS } from "../roteiro";
import { ateParede, longe, type Magia, type Pessoa, type Pt, type Reta, rumoDe } from "./base";
import { esporos } from "./biotica";
import { ENTERRADA, enterrada, estase, giratoria, troca } from "./cinetica";
import { crioforma, encostar, type FormaDoGelo, saturacao } from "./energetica";
import type { Orbita } from "./esferas";
import { barreira, chegaOCaco, estilhacar } from "./material";

const ESTASE = "cinetica_estase", GIRATORIA = "cinetica_barreira_giratoria", LANCADA = "cinetica_enterrada", ESTILHACAR = "material_estilhacar", ESPOROS = "biotica_esporos", CRIOFORMA = "energetica_crioforma", SATURACAO = "energetica_campo_de_saturacao";
const COM_CENA: ReadonlySet<string> = new Set([ESTASE, GIRATORIA, TROCA, LANCADA, BARREIRA, ESTILHACAR, ESPOROS, CRIOFORMA, SATURACAO]);
/** Uma área com testes de várias pessoas: refeito o de uma, a área fica como está e só ela mostra o novo resultado. */
const DE_TODOS: ReadonlySet<string> = new Set([GIRATORIA, ESTILHACAR, ESPOROS]);
/** Passado este tempo, a magia já é assunto velho. */
const VELHO_MS = 15_000;
/** O efeito e o registro chegam separados: quanto um espera pelo outro. */
const DESENCONTRO_MS = 3000, SEM_EFEITO_MS = 8000;
/** Menos que isto não é sair do lugar (m). */
const NO_LUGAR = 0.3;
/** Quando a magia pega, no relógio da prancheta (s). */
const PEGA = { estase: 1.35, giratoria: 1.5, troca: 1.64, esporos: 1.55, saturacao: 1.4 };
/** Para as etiquetas de uma magia que esta pessoa não vê. */
const SEM_DESENHO = { inicio: 0.6 };
const GELOS: readonly FormaDoGelo[] = ["bloco", "coluna", "degraus", "rampa", "superficie"];
const CONDICOES: Record<string, string> = { agarrado: "Agarrado", caido: "Caído", ofuscado: "Ofuscado", sangrando: "Sangrando", saturado: "Saturado", insaturado: "Insaturado" };

export interface ContextoDasMagias {
  /** Quem não aparece aqui está oculto ou saiu da cena. */ mapa: ReadonlyMap<string, NoMapa>;
  paredes: readonly Segmento[];
  /** Quem olha é o narrador. */ narrador: boolean;
  /** A tela do narrador está aberta: é ela que leva os tokens. */ comNarrador: boolean;
  /** Onde a pessoa estava quando a magia começou. */ antes: (conjuracao: string, token: string) => PontoAxial | null;
}
export interface MagiaNoMapa {
  id: string;
  /** `null`: só o resultado aparece, porque a área já está no mapa ou porque quem conjurou não se vê. */ magia: Magia | null;
  etiquetas: CenaDeAtaque | null;
  /** Já valia: entra pronta, sem conjurar de novo. */ pronta: boolean;
  /** Já tinha perdido Durabilidade. */ golpeada: boolean;
}

const metros = (p: PontoAxial): Pt => { const q = emMetros(p); return [q.x, q.y]; };
const retas = (l: readonly Segmento[]): Reta[] => l.map(({ a, b }) => { const M = Math.sqrt(3); return [a.x / M, a.y / M, b.x / M, b.y / M]; });
const acabou = (c: ConjuracaoLida) => { const f = faseDe(c); return f === "fim" || f === "cancelada" || f === "encerrada"; };
const valeu = (c: ConjuracaoLida) => faseDe(c) === "fim" && !c.desfeita;

/** O que uma magia precisa para ser desenhada, venha do registro ou do efeito que ficou. */
interface Fonte { id: string; magia: string; escolha: number; de: string; em: string | null; lugar: Lugar | null; c: ConjuracaoLida | null; filhas: readonly ConjuracaoLida[] }
const doEfeito = (e: Efeito): Fonte => ({ id: e.id, magia: e.magia, escolha: e.escolha, de: e.de, em: e.em, lugar: e.lugar, c: null, filhas: [] });
const daConjuracao = (c: ConjuracaoLida, filhas: readonly ConjuracaoLida[]): Fonte => ({ id: c.id, magia: c.magia, escolha: c.escolha, de: c.de.tokenId, em: c.para?.tokenId ?? null, lugar: c.lugar, c, filhas });

/** O lado para onde os estilhaços voam: o miolo do leque, mesmo que uma parede o tenha cortado. */
function rumoDoCone(l: Lugar): number {
  const c = metros(l.c), ps = (l.pol ?? []).slice(1).map(metros), n = ps.length - 1, meio = Math.round(n / 2);
  const i = ps.map((_, k) => k).sort((a, b) => Math.abs(a - meio) - Math.abs(b - meio)).find((k) => longe(c, ps[k]) > 0.1);
  return i === undefined ? 0 : rumoDe(c, ps[i]) - (i / n - 0.5) * (Math.PI / 4);
}

/** `null`: esta pessoa não vê nada desta magia. */
function desenhar(f: Fonte, x: ContextoDasMagias): Magia | null {
  const gente = (id: string | null, antes = false): Pessoa | null => {
    const l = id === null ? undefined : x.mapa.get(id);
    return l ? { id: id!, em: metros((antes && f.c && x.antes(f.id, id!)) || l.centro), raio: l.raio } : null;
  };
  const agora = (id: string): Pt => metros(x.mapa.get(id)!.centro), de = gente(f.de), { lugar } = f, centro = lugar && metros(lugar.c), paredes = retas(x.paredes), pegou = !f.c || funcionou(f.c);
  switch (f.magia) {
    case ESTASE: {
      if (f.em === f.de) return null;
      const alvo = gente(f.lugar ? null : f.em) ?? (centro ? { id: "", em: centro, raio: 0.4356 } : null);
      return alvo && estase({ de: de?.id === alvo.id ? null : de, alvo, resistiu: !pegou });
    }
    case GIRATORIA:
      return de && giratoria({ de, empurrados: f.filhas.filter((c) => valeu(c) && funcionou(c)).flatMap((c) => { const quem = c.para && gente(c.para.tokenId, true); return quem ? [{ quem, ate: agora(quem.id) }] : []; }) });
    case TROCA: {
      const [a, b] = (f.c?.juntos ?? []).map((id) => gente(id, true));
      return a && b ? troca({ de: de && (gente(f.de, true)), a, b, resistiu: f.filhas.some((c) => !funcionou(c)) }) : null;
    }
    case LANCADA: {
      const alvo = gente(f.em, true);
      if (!alvo) return null;
      const para = agora(alvo.id), saiu = pegou && longe(alvo.em, para) > NO_LUGAR;
      return enterrada({ de, alvo, ate: saiu ? para : null, parede: saiu && ateParede(para, rumoDe(alvo.em, para), alvo.raio + 0.6, paredes) < alvo.raio + 0.6, resistiu: !pegou });
    }
    case BARREIRA:
      return !lugar || !centro ? null : lugar.forma === "domo" ? barreira({ de, forma: { centro, raio: lugar.tam } }) : lugar.a && lugar.b ? barreira({ de, forma: { a: metros(lugar.a), b: metros(lugar.b) } }) : null;
    case ESTILHACAR: {
      if (!lugar || !centro) return null;
      const alvos = f.filhas.filter(valeu).flatMap((c) => { const quem = c.para && c.testada !== "Sobressalto" && gente(c.para.tokenId); return quem ? [{ quem, pega: funcionou(c) }] : []; });
      return estilhacar({ de, fonte: centro, rumo: rumoDoCone(lugar), alcance: lugar.tam, alvos, paredes });
    }
    case ESPOROS:
      return centro && esporos({ de, centro, raio: lugar!.tam, ofuscados: f.filhas.filter((c) => valeu(c) && funcionou(c)).flatMap((c) => gente(c.para?.tokenId ?? null) ?? []), paredes });
    case CRIOFORMA: {
      if (!lugar || !centro) return null;
      const forma = GELOS[f.escolha] ?? "bloco", a = lugar.a && metros(lugar.a), b = lugar.b && metros(lugar.b);
      if (a && b) return crioforma({ de, forma, centro: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], giro: rumoDe(a, b), comprimento: longe(a, b) });
      const encosta = forma === "degraus" ? encostar(centro, paredes) : null;
      return crioforma({ de, forma, centro: encosta?.centro ?? centro, giro: encosta?.giro ?? 0 });
    }
    case SATURACAO: return centro && saturacao({ de, centro, raio: lugar!.tam, alta: f.escolha === 0 });
  }
  return null;
}

// ── As etiquetas ────────────────────────────────────────────────────

const RESISTIU: Rotulo = { texto: "Resistiu", tom: "bom", icone: "escudo" };
function rotuloDe(c: ConjuracaoLida, narrador: boolean): { rotulo: Rotulo; condicao: { slug: string; texto: string } | null } {
  const m = magiaDoCombate(c.magia), pegou = funcionou(c), quanto = c.fim?.dano == null ? undefined : narrador || !c.para?.pn ? c.fim.dano : danoDoGolpe(c), numero = m?.golpe && quanto ? { numero: quanto } : {};
  if (!pegou) return { rotulo: { ...(c.testada === "Esquivar" ? { texto: "Esquivou", tom: "bom", icone: "vento" } : c.testada === "Bloquear" ? { texto: "Bloqueou", tom: "bom", icone: "escudo" } : c.testada === "Sobressalto" ? { texto: "Escapou", tom: "bom", icone: "vento" } : RESISTIU), ...numero }, condicao: null };
  const slug = c.magia === ESTASE ? "agarrado" : m?.condicao && (!m.condicao.critica || margemDaFalha(c) >= 7) ? m.condicao.slug : null, condicao = slug ? { slug, texto: CONDICOES[slug] ?? slug } : null;
  // Sem golpe, a condição é a própria notícia.
  return m?.golpe || !condicao ? { rotulo: { texto: "Atingido", tom: "ruim", icone: "alvo", ...numero }, condicao } : { rotulo: { texto: condicao.texto, tom: "ruim", icone: "alvo", slug: condicao.slug }, condicao: null };
}
function etiquetasDe(id: string, f: Fonte, m: Pick<Magia, "inicio">, so: readonly ConjuracaoLida[] | null, x: ContextoDasMagias): CenaDeAtaque | null {
  type Uma = { quem: string; em: number; rotulo: Rotulo; condicao: { slug: string; texto: string } | null };
  const { lugar } = f, um = (c: ConjuracaoLida, em: number): Uma[] => (c.para && valeu(c) ? [{ quem: c.para.tokenId, em, ...rotuloDe(c, x.narrador) }] : []);
  const quando = (c: ConjuracaoLida): number => {
    if (so) return m.inicio;
    if (f.magia === ESTASE) return PEGA.estase;
    if (f.magia === GIRATORIA) return PEGA.giratoria;
    if (f.magia === TROCA) return PEGA.troca;
    if (f.magia === ESPOROS) return PEGA.esporos;
    if (f.magia === LANCADA) { const l = x.mapa.get(c.para!.tokenId), a = x.antes(f.id, c.para!.tokenId); return !funcionou(c) ? ENTERRADA.resistiu : l && a && longe(metros(l.centro), metros(a)) > NO_LUGAR ? ENTERRADA.parede : ENTERRADA.chao; }
    const l = x.mapa.get(c.para!.tokenId);
    return l && lugar ? chegaOCaco(longe(metros(lugar.c), metros(l.centro))) : m.inicio;
  };
  const deQuem = (so ?? (f.filhas.length ? f.filhas.filter((c) => f.magia !== TROCA || !funcionou(c)) : f.c ? [f.c] : [])).filter((c) => c.para);
  const lista: Uma[] = f.magia === SATURACAO && lugar
    ? [...x.mapa].filter(([, l]) => l.visto && dentroDoLugar(l.centro, lugar)).map(([quem]) => { const slug = f.escolha === 0 ? "saturado" : "insaturado"; return { quem, em: PEGA.saturacao, rotulo: { texto: CONDICOES[slug], tom: "ruim", icone: "alvo", slug }, condicao: null }; })
    : deQuem.flatMap((c) => um(c, quando(c)));
  const linhas = lista.flatMap((l) => { const n = x.mapa.get(l.quem); return n ? [{ l, n }] : []; });
  if (!linhas.length) return null;
  return {
    id, golpe: false, de: null, magia: linhas.map(({ l }) => ({ em: l.em - m.inicio, condicao: l.condicao })),
    linhas: linhas.map(({ l, n }) => ({ alvo: { id: l.quem, em: emMetros(n.centro), raio: n.raio }, fim: "acerta", disparos: 1, lado: 1, rotulo: n.visto ? l.rotulo : null, quina: null, cobertura: null, apara: null, critico: null })),
  };
}

// ── O que tocar ─────────────────────────────────────────────────────

/** Quem é levado de um lugar a outro por esta magia. */
const levados = (c: ConjuracaoLida, filhas: readonly ConjuracaoLida[], todas: readonly ConjuracaoLida[]): string[] =>
  c.magia === TROCA ? (trocou(c, todas) === true ? c.juntos ?? [] : []) : [c, ...filhas].flatMap((q) => (q.para && valeu(q) && funcionou(q) && (q.fim?.metros ?? 0) > 0 ? [q.para.tokenId] : []));
const noNovoLugar = (id: string, token: string, x: ContextoDasMagias): boolean => { const a = x.antes(id, token), l = x.mapa.get(token); return !a || !l || longe(metros(a), metros(l.centro)) > NO_LUGAR; };
const resultadoDe = (cs: readonly ConjuracaoLida[]): Map<string, string> => new Map(cs.map((c) => [c.id, `${faseDe(c)}:${funcionou(c)}:${c.fim?.dano ?? ""}`]));

export interface Passo {
  tocar: MagiaNoMapa[];
  /** O efeito acabou. */ acabar: string[];
  /** Cancelada, desfeita ou fora da vista. */ tirar: string[];
  /** Perdeu Durabilidade. */ golpear: string[];
  /** Quem espera a cena para mostrar o dano e a condição. */ seguram: { cena: string; ids: string[] }[];
  /** Quem já mudou de lugar e a cena ainda não levou. */ prendem: { cena: string; id: string; em: PontoAxial }[];
  /** Já têm desenho, ou ele vem logo: a marcação simples não aparece. */ semMarca: ReadonlySet<string>;
  /** Quantos ms até ler de novo. */ volta: number | null;
}
interface Viva { desde: number; /** O efeito já foi visto na trilha. */ visto: boolean; pd: number | null }

export function criarRoteiroDasMagias() {
  let cena: string | null | undefined, atraso = Infinity;
  const tocadas = new Map<string, Map<string, string>>(), prontas = new Map<string, { r: string; espera: number; em: number }>(), vivas = new Map<string, Viva>(), vistos = new Set<string>(), sozinhos = new Map<string, number>();
  return (todas: readonly ConjuracaoLida[], efeitos: readonly Efeito[], sceneId: string | null, agora: number, x: ContextoDasMagias): Passo => {
    const p: Passo = { tocar: [], acabar: [], tirar: [], golpear: [], seguram: [], prendem: [], semMarca: new Set(), volta: null }, primeira = cena !== sceneId, horas: number[] = [];
    const jaVem = new Set<string>();
    if (primeira) { cena = sceneId; tocadas.clear(); prontas.clear(); vivas.clear(); vistos.clear(); sozinhos.clear(); }
    for (const c of todas) atraso = Math.min(atraso, agora - c.mudou);
    const doMapa = new Map(efeitos.filter((e) => COM_CENA.has(e.magia)).map((e) => [e.id, e]));
    for (const id of doMapa.keys()) vistos.add(id);
    const sumir = (id: string) => { p.tirar.push(id); vivas.delete(id); };
    const comecar = (f: Fonte, m: Magia, etiquetas: CenaDeAtaque | null, pronta: boolean, e: Efeito | undefined) => {
      p.tocar.push({ id: f.id, magia: m, etiquetas, pronta, golpeada: pronta && !!e && (e.pd ?? 0) < (e.pdMax ?? 0) });
      if (m.dura === undefined) vivas.set(f.id, { desde: agora, visto: !!e, pd: e?.pd ?? null });
    };
    /** Ainda não é a hora: o efeito espera pela cena dele. */
    const esperando = new Set<string>(), caladas = new Set<string>();

    for (const c of todas) {
      if (c.tipo !== "conjurar" || !COM_CENA.has(c.magia)) continue;
      if (c.discreta) { caladas.add(c.id); continue; }
      const { id } = c, filhas = todas.filter((q) => q.grupo === id), vez = [c, ...filhas], ja = tocadas.get(id);
      const nada = c.cancelada || c.desfeita || faseDe(c) === "encerrada" || (c.magia === TROCA && filhas.some((q) => q.desfeita || q.cancelada || q.encerrada));
      if (nada) { if (ja || prontas.has(id) || vivas.has(id)) sumir(id); prontas.delete(id); tocadas.delete(id); caladas.add(id); continue; }
      const faltam = c.fim && (c.atingidos?.length ?? 0) > filhas.length, move = levados(c, filhas, todas), falta = move.some((q) => !noNovoLugar(id, q, x));
      const aberta = !vez.every(acabou), r = resultadoDe(vez), chave = [...r].join("|"), mudou = Math.max(...vez.map((q) => q.mudou));
      const deArea = DE_TODOS.has(c.magia) && !!ja;
      if (!deArea && aberta && ja) { sumir(id); tocadas.delete(id); }
      // Quem já tem dano ou lugar novo espera a cena; quem mudou depois dela, só a etiqueta.
      const novo = (q: ConjuracaoLida) => valeu(q) && tocadas.get(id)?.get(q.id) !== r.get(q.id);
      const pendentes = primeira ? [] : vez.filter((q) => q.para && novo(q));
      if (deArea) {
        const mudaram = pendentes.filter((q) => ja!.has(q.id)), m = mudaram.length ? desenhar(daConjuracao(c, filhas), x) : null, so = m && etiquetasDe(`${id}:${chave.length}:${agora}`, daConjuracao(c, filhas), m, mudaram, x);
        if (so) p.tocar.push({ id: so.id, magia: null, etiquetas: so, pronta: false, golpeada: false });
        if (mudaram.length) tocadas.set(id, r);
        continue;
      }
      if (ja && [...ja].join("|") === chave) continue;
      if (ja) { sumir(id); tocadas.delete(id); }
      const velha = agora - mudou - atraso > VELHO_MS;
      if (!aberta && !prontas.has(id) && (primeira || velha)) { tocadas.set(id, r); continue; }
      esperando.add(id);
      if (pendentes.length) p.seguram.push({ cena: id, ids: pendentes.map((q) => q.para!.tokenId) });
      for (const q of move) { const a = x.antes(id, q); if (a && x.mapa.has(q)) p.prendem.push({ cena: id, id: q, em: a }); }
      if (aberta) { prontas.delete(id); continue; }
      const espera = faltam ? TESTE_MS : falta && x.comNarrador ? APLICAR_MS : c.teste || filhas.length ? ESPERA_MS : 0, antes = prontas.get(id), em = antes && antes.r === chave && antes.espera === espera ? antes.em : agora + espera;
      if (em > agora) { prontas.set(id, { r: chave, espera, em }); horas.push(em); continue; }
      prontas.delete(id); esperando.delete(id); tocadas.set(id, r);
      // Ninguém trocou de lugar: não há troca para mostrar.
      const f = daConjuracao(c, filhas), m = c.magia === TROCA && move.length > 0 && falta ? null : desenhar(f, x);
      if (m) { comecar(f, m, etiquetasDe(id, f, m, null, x), false, doMapa.get(id)); continue; }
      // Quem conjurou está oculto: quem foi pego ainda mostra o que sofreu.
      const so = c.magia === TROCA ? null : etiquetasDe(id, f, SEM_DESENHO, null, x);
      if (so) p.tocar.push({ id, magia: null, etiquetas: so, pronta: false, golpeada: false }); else p.tirar.push(id);
    }

    for (const e of doMapa.values()) {
      const { id } = e, v = vivas.get(id);
      if (v) {
        v.visto = true;
        if (e.pd !== null && v.pd !== null && e.pd < v.pd) p.golpear.push(id);
        v.pd = e.pd;
        // Quem a carrega saiu da vista: a magia vai junto.
        if ((e.magia === GIRATORIA && !x.mapa.has(e.de)) || (e.magia === ESTASE && !e.lugar && e.em !== null && !x.mapa.has(e.em))) { sumir(id); sozinhos.set(id, 0); }
        continue;
      }
      if (e.discreta || esperando.has(id) || caladas.has(id)) continue;
      if (!primeira && !tocadas.has(id)) {
        const desde = sozinhos.get(id) ?? agora;
        sozinhos.set(id, desde);
        if (agora - desde < DESENCONTRO_MS) { horas.push(desde + DESENCONTRO_MS); jaVem.add(id); continue; }
      }
      const f = { ...doEfeito(e), filhas: todas.filter((q) => q.grupo === id) }, m = desenhar(f, x);
      if (m) comecar(f, m, null, true, e);
    }
    for (const [id, v] of vivas) {
      if (doMapa.has(id)) continue;
      if (v.visto || vistos.has(id) || agora - v.desde >= SEM_EFEITO_MS) { p.acabar.push(id); vivas.delete(id); } else horas.push(v.desde + SEM_EFEITO_MS);
    }
    p.semMarca = new Set([...vivas.keys(), ...jaVem]);
    p.volta = horas.length ? Math.max(0, Math.min(...horas) - agora) : null;
    return p;
  };
}

// ── As Esferas ──────────────────────────────────────────────────────

/** As esferas em volta de cada um: as que esperam e as que já foram gastas num ataque que ainda não se viu. */
export function orbitasDe(efeitos: readonly Efeito[], todas: readonly ConjuracaoLida[], trocas: readonly Troca[], ja: (grupoId: string) => boolean, mapa: ContextoDasMagias["mapa"], prontas: boolean): Orbita[] {
  const caladas = new Set(todas.filter((c) => c.discreta).map((c) => c.id)), por = new Map<string, Orbita>();
  const raio = (id: string) => mapa.get(id)?.raio;
  for (const e of efeitos) { const r = e.magia === ESFERAS && e.esferas !== null && !e.discreta && !caladas.has(e.id) ? raio(e.de) : undefined; if (r !== undefined) por.set(e.id, { id: e.id, de: e.de, raio: r, n: e.esferas!, presas: [], prontas }); }
  for (const t of trocas) {
    if (!t.esferasId || t.discreta || t.fase === "cancelada" || t.encerrada || ja(t.grupoId)) continue;
    const r = raio(t.atacante.tokenId), o = por.get(t.esferasId) ?? (r === undefined ? null : { id: t.esferasId, de: t.atacante.tokenId, raio: r, n: 0, presas: [] });
    if (o) por.set(t.esferasId, { ...o, presas: [...o.presas, { cena: t.grupoId, alvos: t.alvos.map((a) => ({ id: a.alvo.tokenId, q: Math.max(1, a.disparos) })) }] });
  }
  return [...por.values()];
}
