/**
 * Do registro e dos efeitos às magias do mapa: qual começa agora, qual acaba,
 * qual some e quem espera por ela. Puro, como o `roteiro` dos ataques. A cena
 * toca quando ninguém tem mais nada a escolher; o que dura fica até o efeito
 * sair da trilha.
 */

import type { PontoAxial } from "../../../dominio/escalaMapa";
import type { Segmento } from "../../../dominio/visao";
import { emMetros } from "../../area";
import { ARPAO, ARPAO_NO_PONTO, CAMPO_CONGELADO, CARGA_REMOTA, CLARAO, CONDUCAO, ESCONDIDA, EXPANSAO, EXPLODE, FIXACAO, FLECHA_EXPLOSIVA, FLECHA_TOXICA, FUMACA, MAR_DE_FOGO, MINA, ONDA, PEM, PUXAR } from "../../arsenalNoMapa";
import { type ConjuracaoLida, danoDoGolpe, faseDe, funcionou, margemDaFalha, sofreu, trocou } from "../../conjuracao";
import { dentroDoLugar, type Efeito, type Lugar } from "../../efeitos";
import { ASSOMBRAR, BARREIRA, BLACKOUT, COMANDO, ENLACE, ESFERAS, GAIOLA, GRITO, HESITACAO, ISOLAR, LAPLACE, magiaDoCombate, MANADA, MARIONETE, NUBLAR, PACOTE, REDLINE, RUIDO, TROCA, ULTIMO_CICLO, USURPACAO, VEU } from "../../magias";
import { conjuracaoDe, MEDO, sombraNaRodada } from "../../mente";
import { grupoDoEnlace } from "../../noAtaque";
import type { Troca } from "../../troca";
import type { CenaDeAtaque, Rotulo } from "../motor";
import { APLICAR_MS, ESPERA_MS, type NoMapa, TESTE_MS } from "../roteiro";
import { arpao, atingidoPorPerto, campoCongelado, claraoDifuso, conducao, estouro, fixacao, instalado, marDeFogo, ondaAmpla, PEGA_NA_CONDUCAO, PEGA_NA_ONDA, PEGA_NO_CLARAO, PEGA_NO_ESTOURO, PEGA_NO_PUXAR, puxar, TIPO_DO_EXPLOSIVO } from "./arsenal";
import { ateParede, longe, type Magia, type Pessoa, type Pt, type Reta, rumoDe } from "./base";
import { esporos } from "./biotica";
import { ENTERRADA, enterrada, estase, giratoria, troca } from "./cinetica";
import { DUVIDA, fantasma, hesitacao, muralha, muralhaUsada, TALHO, TUNEL, tunel, VOLTA } from "./cognitiva";
import { APAGA, ASSOMBRA, assombrar, BATE_EM, chaveDoSusto, comando, ENTRA, FIM_DE, gaiola, GRITA, grito, IMPULSO_TOMA, manada, marionete, NUBLA, nublar, type Pego, SAI, TOMA, VELA, veu } from "./cognitiva3";
import { crioforma, encostar, type FormaDoGelo, saturacao } from "./energetica";
import type { Orbita } from "./esferas";
import { barreira, chegaOCaco, estilhacar } from "./material";
import { ANTECIPA, blackout, chaveDoEvitado, FRAGMENTA, laplace, LIMITE, redline, usurpacao } from "./sinaptica3";
import { DESMONTA, enlace, FECHA, isolar, MALHA, marcador, pacote, ruidoso, TRAVA, ultimoCiclo } from "./sinaptica";
import { RESISTE, resistida } from "./vertentes";

const ESTASE = "cinetica_estase", GIRATORIA = "cinetica_barreira_giratoria", LANCADA = "cinetica_enterrada", ESTILHACAR = "material_estilhacar", ESPOROS = "biotica_esporos", CRIOFORMA = "energetica_crioforma", SATURACAO = "energetica_campo_de_saturacao";
const FANTASMA = "cognitiva_ataque_fantasma", TUNEL_ATENCIONAL = "cognitiva_tunel_atencional", MURALHA = "cognitiva_muralha_mental";
const ESTOUROS = Object.keys(TIPO_DO_EXPLOSIVO);
const COM_CENA: ReadonlySet<string> = new Set([...ESTOUROS, MINA, CARGA_REMOTA, CLARAO, ONDA, ARPAO, ARPAO_NO_PONTO, PUXAR, CONDUCAO, FIXACAO, CAMPO_CONGELADO, MAR_DE_FOGO, ESTASE, GIRATORIA, TROCA, LANCADA, BARREIRA, ESTILHACAR, ESPOROS, CRIOFORMA, SATURACAO, FANTASMA, TUNEL_ATENCIONAL, MURALHA, HESITACAO, PACOTE, RUIDO, ISOLAR, ULTIMO_CICLO, ENLACE, GRITO, ASSOMBRAR, GAIOLA, MANADA, VEU, NUBLAR, COMANDO, MARIONETE, BLACKOUT, REDLINE, USURPACAO, LAPLACE]);
/** Uma cena só para vários efeitos, um em cada pessoa: vive enquanto restar algum. */
const EM_GRUPO: ReadonlySet<string> = new Set([MANADA, VEU, NUBLAR, COMANDO]);
/** Ficam em alguém: quando essa pessoa sai da vista, a magia vai junto. */
const EM_ALGUEM: ReadonlySet<string> = new Set([ESTASE, TUNEL_ATENCIONAL, ISOLAR, ULTIMO_CICLO, MURALHA, ARPAO, FIXACAO, ASSOMBRAR, GAIOLA, MARIONETE, REDLINE, LAPLACE]);
/** A cena acaba e o efeito continua: quem o mostra é a fumaça do Ambiente ou o contorno. */
const SO_A_CHEGADA: ReadonlySet<string> = new Set([FUMACA, PEM]);
/** Testes que vêm do disparo ou de pisar no que ele deixou: não têm uma conjuração acima deles. */
const AVULSOS: ReadonlySet<string> = new Set([EXPANSAO, FLECHA_EXPLOSIVA, FLECHA_TOXICA, CAMPO_CONGELADO, MAR_DE_FOGO]);
/** Se o alvo resiste, a força se quebra em volta dele. */
const RESISTIVEIS: ReadonlySet<string> = new Set([FANTASMA, TUNEL_ATENCIONAL, HESITACAO, PACOTE, ISOLAR, ASSOMBRAR, GAIOLA, MARIONETE, USURPACAO]);
/** O nome aparece em quem recebeu, no instante em que a magia pega. */
const COM_NOME: Record<string, { em: number; bom?: true }> = { [TUNEL_ATENCIONAL]: { em: TUNEL }, [HESITACAO]: { em: DUVIDA }, [PACOTE]: { em: TRAVA }, [ISOLAR]: { em: FECHA }, [MURALHA]: { em: 1.4, bom: true }, [ULTIMO_CICLO]: { em: 1.95, bom: true }, [ENLACE]: { em: MALHA, bom: true }, [GAIOLA]: { em: APAGA }, [MANADA]: { em: IMPULSO_TOMA }, [VEU]: { em: VELA, bom: true }, [NUBLAR]: { em: NUBLA + 0.1 }, [COMANDO]: { em: TOMA }, [MARIONETE]: { em: TOMA }, [REDLINE]: { em: LIMITE, bom: true }, [USURPACAO]: { em: FRAGMENTA } };
/** Até onde se vê um dispositivo mandar sinal ao alvo do Isolar (m). */
const SINAL = 8;
/** Quanto se espera pelo teste repetido depois que a Muralha se gasta. */
const GOLPE_MS = 8000;
/** Uma área com testes de várias pessoas: refeito o de uma, a área fica como está e só ela mostra o novo resultado. */
const DE_TODOS: ReadonlySet<string> = new Set([GIRATORIA, ESTILHACAR, ESPOROS, ...ESTOUROS, CLARAO, ONDA, GRITO]);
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
const CONDICOES: Record<string, string> = { agarrado: "Agarrado", caido: "Caído", ofuscado: "Ofuscado", sangrando: "Sangrando", saturado: "Saturado", insaturado: "Insaturado", lento: "Lento", atordoado: "Atordoado", cego: "Cego", envenenado: "Envenenado" };

export interface ContextoDasMagias {
  /** Quem não aparece aqui está oculto ou saiu da cena. */ mapa: ReadonlyMap<string, NoMapa>;
  paredes: readonly Segmento[];
  /** Quem olha é o narrador. */ narrador: boolean;
  /** A tela do narrador está aberta: é ela que leva os tokens. */ comNarrador: boolean;
  /** Os dispositivos que esta pessoa já achou. */ dispositivos?: readonly PontoAxial[];
  /** Este token é de um jogador. */ doJogador?: (id: string) => boolean;
  /** Os ataques que já apareceram no mapa. */ ataques?: readonly { de: string; para: readonly string[]; em: number }[];
  /** Cada disparo, pelo `workflowId`: ainda não apareceu, apareceu nesta tela, ou é de antes dela. */ tiros?: ReadonlyMap<string, "espera" | "agora" | "antes">;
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
interface Fonte { id: string; magia: string; escolha: number; de: string; em: string | null; lugar: Lugar | null; quem: string | null; /** O ponto onde a flecha cravou. */ marca?: PontoAxial; /** Um efeito em cada pessoa. */ grupo?: readonly Efeito[]; /** Nublar: quem está protegido. */ gente?: readonly string[]; c: ConjuracaoLida | null; filhas: readonly ConjuracaoLida[] }
const doEfeito = (e: Efeito): Fonte => ({ id: e.id, magia: e.magia, escolha: e.escolha, de: e.de, em: e.em, lugar: e.lugar, quem: e.quem, ...(e.marca ? { marca: e.marca.c } : {}), ...(e.gente ? { gente: e.gente } : {}), c: null, filhas: [] });
const daConjuracao = (c: ConjuracaoLida, filhas: readonly ConjuracaoLida[]): Fonte => ({ id: c.id, magia: c.magia, escolha: c.escolha, de: c.de.tokenId, em: c.para?.tokenId ?? null, lugar: c.lugar, quem: c.quem ?? null, c, filhas });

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
    return l ? { id: id!, em: metros((antes && f.c && x.antes(f.id, id!)) || l.centro), raio: l.raio, ...(l.olhos ? { olhos: l.olhos } : {}), ...(l.maquina ? { maquina: true as const } : {}) } : null;
  };
  const agora = (id: string): Pt => metros(x.mapa.get(id)!.centro), de = gente(f.de), { lugar } = f, centro = lugar && metros(lugar.c), paredes = retas(x.paredes), pegou = !f.c || funcionou(f.c);
  if (RESISTIVEIS.has(f.magia) && !pegou) { const alvo = gente(f.em); return alvo && resistida({ de: de?.id === alvo.id ? null : de, alvo, vertente: f.magia.startsWith("cognitiva") ? "cognitiva" : "sinaptica" }); }
  const tipo = TIPO_DO_EXPLOSIVO[f.magia], pegos = (antes = false) => f.filhas.filter(valeu).flatMap((c) => { const quem = c.para && gente(c.para.tokenId, antes); return quem ? [{ quem, leva: funcionou(c) || (c.fim?.dano ?? 0) > 0, c }] : []; });
  /** Quem a magia alcançou, tenha resistido ou não; sem o registro, quem ainda a carrega. */
  const foram = (): Pego[] => (f.c ? f.filhas.filter(valeu).flatMap((c) => { const quem = c.para && gente(c.para.tokenId); return quem ? [{ quem, pega: funcionou(c) }] : []; }) : (f.grupo ?? []).flatMap((e) => { const quem = e.em !== e.de && gente(e.em); return quem ? [{ quem, pega: true }] : []; }));
  if (tipo) return centro && estouro({ tipo, de, centro, raio: lugar!.tam, alvos: pegos(), paredes });
  switch (f.magia) {
    case MINA: case CARGA_REMOTA: return centro && instalado({ tipo: f.magia === MINA ? "mina" : "carga", centro, raio: 2, paredes, oculta: f.escolha === ESCONDIDA });
    case CLARAO: return centro && claraoDifuso({ de, centro, rumo: rumoDoCone(lugar!), alcance: lugar!.tam, area: (lugar!.pol ?? []).map(metros), alvos: pegos() });
    case ONDA: return centro && ondaAmpla({ de, centro, rumo: rumoDoCone(lugar!), alcance: lugar!.tam, area: (lugar!.pol ?? []).map(metros), alvos: pegos(true).map((q) => { const para = agora(q.quem.id); return { ...q, ate: funcionou(q.c) && longe(para, q.quem.em) > NO_LUGAR ? para : null }; }) });
    case CAMPO_CONGELADO: return centro && campoCongelado({ centro, rumo: rumoDoCone(lugar!), alcance: lugar!.tam, area: (lugar!.pol ?? []).map(metros) });
    case MAR_DE_FOGO: return centro && marDeFogo({ centro, raio: lugar!.tam, paredes });
    case ARPAO: case ARPAO_NO_PONTO: { const alvo = gente(f.em); return de && (alvo || centro) ? arpao({ de, alvo, ponto: centro }) : null; }
    case FIXACAO: { const alvo = gente(f.em); return alvo && f.marca ? fixacao({ de, alvo, parede: metros(f.marca) }) : null; }
    case PUXAR: { const alvo = gente(f.em, true), para = alvo && agora(alvo.id); return de && alvo ? puxar({ de, alvo, ate: pegou && longe(para!, alvo.em) > NO_LUGAR ? para : null }) : null; }
    case CONDUCAO: { const alvo = gente(f.em); return de && alvo && alvo.id !== de.id ? conducao({ de, alvo, resistiu: !pegou }) : null; }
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
    case FANTASMA: case TUNEL_ATENCIONAL: case HESITACAO: case PACOTE: case MURALHA: case ULTIMO_CICLO: {
      const alvo = gente(f.em), quem = de?.id === f.em ? null : de;
      if (!alvo) return null;
      return f.magia === FANTASMA ? fantasma({ de: quem, alvo }) : f.magia === TUNEL_ATENCIONAL ? tunel({ de: quem, alvo, foco: f.quem }) : f.magia === HESITACAO ? hesitacao({ de: quem, alvo }) : f.magia === PACOTE ? pacote({ de: quem, alvo }) : f.magia === MURALHA ? muralha({ de: quem, alvo }) : ultimoCiclo({ de: quem, alvo });
    }
    case ISOLAR: {
      const alvo = gente(f.lugar ? null : f.em) ?? (centro ? { id: "", em: centro, raio: 0.4356 } : null);
      return alvo && isolar({ de: de?.id === alvo.id ? null : de, alvo, fontes: (x.dispositivos ?? []).map(metros).filter((q) => { const d = longe(q, alvo.em); return d > 1.2 && d <= SINAL; }) });
    }
    case RUIDO: return centro && ruidoso({ de, centro, raio: lugar!.tam, pol: lugar!.forma === "contorno" ? (lugar!.pol ?? []).map(metros) : null });
    // Só a chegada: o que fica são os marcadores.
    case ENLACE: { const todos = (f.c?.juntos ?? []).flatMap((id) => gente(id) ?? []); return f.c && (de || todos.length) ? enlace({ de, gente: todos }) : null; }
    case GRITO: { const alvos = foram(); return alvos.length ? grito({ de, alvos }) : null; }
    case MANADA: { const alvos = foram(); return alvos.length ? manada({ de, fonte: gente(f.quem), alvos, medo: f.escolha === MEDO }) : null; }
    case COMANDO: { const alvos = foram(); return alvos.length ? comando({ de, alvos }) : null; }
    case VEU: { const todos = (f.c?.juntos ?? f.grupo?.map((e) => e.em) ?? []).flatMap((id) => gente(id) ?? []); return todos.length ? veu({ de, alvos: todos }) : null; }
    case NUBLAR: { const todos = (f.c?.juntos ?? f.gente ?? []).flatMap((id) => gente(id) ?? []); return de || todos.length ? nublar({ de, raio: magiaDoCombate(NUBLAR)!.raio ?? 3, protegidos: todos, pegos: f.c ? foram() : [] }) : null; }
    case ASSOMBRAR: case GAIOLA: case MARIONETE: case REDLINE: {
      const alvo = gente(f.em), quem = de?.id === f.em ? null : de;
      if (!alvo) return null;
      return f.magia === ASSOMBRAR ? assombrar({ de: quem, alvo }) : f.magia === GAIOLA ? gaiola({ de: quem, alvo }) : f.magia === MARIONETE ? marionete({ de: quem, alvo }) : redline({ de: quem, alvo });
    }
    case USURPACAO: { const alvo = gente(f.em); return alvo && usurpacao({ de, alvo, novo: gente(f.quem) }); }
    case BLACKOUT: return centro && blackout({ de, centro, raio: lugar!.tam, aparelhos: (x.dispositivos ?? []).map(metros) });
    case LAPLACE: return de && laplace({ de });
    case SATURACAO: return centro && saturacao({ de, centro, raio: lugar!.tam, alta: f.escolha === 0 });
  }
  return null;
}

// ── As etiquetas ────────────────────────────────────────────────────

const RESISTIU: Rotulo = { texto: "Resistiu", tom: "bom", icone: "escudo" };
const nomeDa = (magia: string): Rotulo => ({ texto: magiaDoCombate(magia)?.nome ?? "", tom: COM_NOME[magia]?.bom ? "bom" : "ruim", icone: "alvo", magia });
function rotuloDe(c: ConjuracaoLida, narrador: boolean): { rotulo: Rotulo; condicao: { slug: string; texto: string } | null } {
  const m = magiaDoCombate(c.magia), pegou = funcionou(c), quanto = c.fim?.dano == null ? undefined : narrador || !c.para?.pn ? c.fim.dano : danoDoGolpe(c), numero = m?.golpe && quanto ? { numero: quanto } : {};
  if (!pegou) return { rotulo: { ...(c.testada === "Esquivar" ? { texto: "Esquivou", tom: "bom", icone: "vento" } : c.testada === "Bloquear" ? { texto: "Bloqueou", tom: "bom", icone: "escudo" } : c.testada === "Sobressalto" ? { texto: "Escapou", tom: "bom", icone: "vento" } : RESISTIU), ...numero }, condicao: null };
  if (c.tipo === "sofrer" || (c.tipo === "repetir" && c.magia === ASSOMBRAR)) return { rotulo: { texto: "Atingido", tom: "ruim", icone: "alvo", ...(quanto ? { numero: quanto } : {}) }, condicao: null };
  if (c.magia === PUXAR) return { rotulo: { texto: "Puxado", tom: "ruim", icone: "alvo" }, condicao: null };
  const tira = !m?.golpe ? sofreu(c) : null;
  if (tira?.pa && !tira.condicao) return { rotulo: { texto: `–${tira.pa} PA`, tom: "ruim", icone: "alvo" }, condicao: null };
  const slug = m?.grave && tira?.condicao ? tira.condicao.slug : c.magia === ESTASE ? "agarrado" : m?.condicao && (!m.condicao.critica || margemDaFalha(c) >= 7) ? m.condicao.slug : null, condicao = slug ? { slug, texto: CONDICOES[slug] ?? slug } : null;
  if (m?.traz) return { rotulo: { texto: CONDICOES[m.traz] ?? m.nome, tom: "ruim", icone: "alvo", slug: m.traz }, condicao: null };
  if (COM_NOME[c.magia]) return { rotulo: nomeDa(c.magia), condicao: null };
  // Sem golpe, a condição é a própria notícia.
  return m?.golpe || !condicao ? { rotulo: { texto: "Atingido", tom: "ruim", icone: "alvo", ...numero }, condicao } : { rotulo: { texto: condicao.texto, tom: "ruim", icone: "alvo", slug: condicao.slug }, condicao: null };
}
function etiquetasDe(id: string, f: Fonte, m: Pick<Magia, "inicio">, so: readonly ConjuracaoLida[] | null, x: ContextoDasMagias): CenaDeAtaque | null {
  type Uma = { quem: string; em: number; rotulo: Rotulo; condicao: { slug: string; texto: string } | null };
  const { lugar } = f, um = (c: ConjuracaoLida, em: number): Uma[] => (c.para && valeu(c) ? [{ quem: c.para.tokenId, em, ...rotuloDe(c, x.narrador) }] : []);
  const quando = (c: ConjuracaoLida): number => {
    if (so) return m.inicio;
    if (RESISTIVEIS.has(f.magia) && !funcionou(c)) return RESISTE;
    if (f.magia === FANTASMA) return TALHO;
    if (f.magia === GRITO) return GRITA;
    if (f.magia === ASSOMBRAR) return ASSOMBRA;
    if (COM_NOME[f.magia]) return COM_NOME[f.magia].em;
    if (TIPO_DO_EXPLOSIVO[f.magia]) return PEGA_NO_ESTOURO(f.magia);
    if (f.magia === CLARAO) return PEGA_NO_CLARAO;
    if (f.magia === PUXAR) return PEGA_NO_PUXAR;
    if (f.magia === CONDUCAO) return PEGA_NA_CONDUCAO;
    if (f.magia === ONDA) { const a = x.antes(f.id, c.para!.tokenId) ?? x.mapa.get(c.para!.tokenId)?.centro; return a && lugar ? PEGA_NA_ONDA(longe(metros(lugar.c), metros(a))) : m.inicio; }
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
    : f.magia === ENLACE || f.magia === VEU ? (f.c?.juntos ?? []).map((quem) => ({ quem, em: COM_NOME[f.magia].em, rotulo: nomeDa(f.magia), condicao: null }))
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
  /** Algo aconteceu com uma magia que está no mapa. */ avisar: { id: string; chave: string; antigo: boolean }[];
  /** Quem espera a cena para mostrar o dano e a condição. */ seguram: { cena: string; ids: string[] }[];
  /** Quem já mudou de lugar e a cena ainda não levou. */ prendem: { cena: string; id: string; em: PontoAxial }[];
  /** Já têm desenho, ou ele vem logo: a marcação simples não aparece. */ semMarca: ReadonlySet<string>;
  /** Quantos ms até ler de novo. */ volta: number | null;
}
interface Viva { desde: number; /** O efeito já foi visto na trilha. */ visto: boolean; pd: number | null; magia: string; escolha: number; em: string | null; /** O que a cena já soube: quem atacou o alvo do Túnel, quem saiu do grupo, a sombra de cada rodada. */ avisados: Set<string>; /** Quem está nela agora. */ dentro: ReadonlySet<string> }
/** Quem já ameaçou esta pessoa: um ataque, ou uma magia do outro lado. */
function ameacas(e: Efeito, todas: readonly ConjuracaoLida[], x: ContextoDasMagias): string[] {
  const c = todas.find((q) => q.id === e.id);
  if (!c || e.em === null) return [];
  const alvo = e.em, lado = c.para?.pn;
  return [...new Set([
    ...(x.ataques ?? []).filter((t) => t.em > c.mudou && t.para.includes(alvo)).map((t) => t.de),
    ...todas.filter((q) => q.tipo === "conjurar" && q.id !== c.id && q.mudou > c.mudou && valeu(q) && q.de.pn !== lado && (q.para?.tokenId === alvo || q.atingidos?.includes(alvo))).map((q) => q.de.tokenId),
  ])].filter((id) => id !== alvo);
}
/** Quem carrega uma magia de grupo: os protegidos do Nublar, ou cada um que tem o efeito dela. */
const dentroDe = (f: Pick<Fonte, "magia" | "gente" | "grupo">): Set<string> => new Set(f.magia === NUBLAR ? f.gente ?? [] : (f.grupo ?? []).flatMap((e) => e.em ?? []));
/** `giro`: em graus, como na tela. */
const rotuloSolto = (id: string, quem: string, em: number, rotulo: Rotulo, x: ContextoDasMagias): CenaDeAtaque | null => {
  const n = x.mapa.get(quem);
  return n?.visto ? { id, golpe: false, de: null, magia: [{ em, condicao: null }], linhas: [{ alvo: { id: quem, em: emMetros(n.centro), raio: n.raio }, fim: "acerta", disparos: 1, lado: 1, rotulo, quina: null, cobertura: null, apara: null, critico: null }] } : null;
};

export function criarRoteiroDasMagias() {
  let cena: string | null | undefined, atraso = Infinity;
  const tocadas = new Map<string, Map<string, string>>(), prontas = new Map<string, { r: string; espera: number; em: number }>(), vivas = new Map<string, Viva>(), vistos = new Set<string>(), sozinhos = new Map<string, number>();
  /** Marcadores do Enlace no mapa, os Enlaces que já se viu e as Muralhas gastas à espera do teste repetido. */
  const iniciados = new Set<string>(), avulsas = new Map<string, string>();
  const marcas = new Map<string, string>(), enlaces = new Set<string>(), gastas = new Map<string, { em: string; desde: number }>(), golpes = new Set<string>();
  return (todas: readonly ConjuracaoLida[], efeitos: readonly Efeito[], sceneId: string | null, agora: number, x: ContextoDasMagias): Passo => {
    const p: Passo = { tocar: [], acabar: [], tirar: [], golpear: [], avisar: [], seguram: [], prendem: [], semMarca: new Set(), volta: null }, primeira = cena !== sceneId, horas: number[] = [];
    const jaVem = new Set<string>();
    if (primeira) { cena = sceneId; tocadas.clear(); prontas.clear(); vivas.clear(); vistos.clear(); sozinhos.clear(); iniciados.clear(); avulsas.clear(); marcas.clear(); enlaces.clear(); gastas.clear(); golpes.clear(); }
    for (const c of todas) atraso = Math.min(atraso, agora - c.mudou);
    const doMapa = new Map(efeitos.filter((e) => COM_CENA.has(e.magia) && !e.livre && e.magia !== ENLACE && !SO_A_CHEGADA.has(e.magia) && !EM_GRUPO.has(e.magia)).map((e) => [e.id, e])), grupos = new Map<string, Efeito[]>();
    for (const e of efeitos) if (EM_GRUPO.has(e.magia)) grupos.set(conjuracaoDe(e.id), [...(grupos.get(conjuracaoDe(e.id)) ?? []), e]);
    // Do Nublar, quem manda é a aura: sem ela, quem ignorava volta a notar.
    for (const [id, l] of grupos) { const e = l[0].magia === NUBLAR ? l.find((q) => q.em === q.de) : l[0]; if (e) doMapa.set(id, { ...e, id }); }
    for (const id of doMapa.keys()) vistos.add(id);
    const sumir = (id: string) => { p.tirar.push(id); vivas.delete(id); };
    const comecar = (f: Fonte, m: Magia, etiquetas: CenaDeAtaque | null, pronta: boolean, e: Efeito | undefined) => {
      p.tocar.push({ id: f.id, magia: m, etiquetas, pronta, golpeada: pronta && !!e && (e.pd ?? 0) < (e.pdMax ?? 0) });
      if (m.dura === undefined) vivas.set(f.id, { desde: agora, visto: !!e, pd: e?.pd ?? null, magia: f.magia, escolha: f.escolha, em: f.em, avisados: new Set(), dentro: dentroDe(f) });
    };
    /** Ainda não é a hora: o efeito espera pela cena dele. */
    const esperando = new Set<string>(), caladas = new Set<string>();

    for (const c of todas) {
      if (c.tipo !== "conjurar" || !COM_CENA.has(c.magia) || c.naAcao?.laplace) continue;
      // A máquina obedece, mas ainda não se sabe em quem ela vai atirar, nem se vai.
      if (c.magia === USURPACAO && c.naAcao && !c.quem && !c.trocou && funcionou(c) && !c.desfeita && !c.cancelada) continue;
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

    for (const c of todas) {
      const daMente = c.tipo === "sofrer" || (c.tipo === "repetir" && c.magia === ASSOMBRAR);
      if (c.tipo === "conjurar" || !(AVULSOS.has(c.magia) || daMente) || c.discreta) continue;
      const { id } = c, r = `${faseDe(c)}:${funcionou(c)}:${c.fim?.dano ?? ""}`, ja = avulsas.get(id);
      if (c.cancelada || c.desfeita) { if (ja !== undefined) p.tirar.push(id); avulsas.set(id, r); continue; }
      if (!valeu(c) || ja === r) continue;
      if (primeira || agora - c.mudou - atraso > VELHO_MS) { avulsas.set(id, r); continue; }
      // O disparo que pediu o teste vem antes.
      if (c.golpe && x.tiros?.get(c.golpe.workflowId) === "espera") { if (c.para) p.seguram.push({ cena: id, ids: [c.para.tokenId] }); continue; }
      avulsas.set(id, r);
      const alvo = c.para && x.mapa.get(c.para.tokenId), de = x.mapa.get(c.de.tokenId), pega = funcionou(c);
      const m = alvo && pega && !daMente && c.magia !== CAMPO_CONGELADO ? atingidoPorPerto({ alvo: { id: c.para!.tokenId, em: metros(alvo.centro), raio: alvo.raio }, de: c.golpe && de ? metros(de.centro) : null, cor: c.magia === FLECHA_TOXICA ? "veneno" : "fogo" }) : null;
      const etiquetas = etiquetasDe(id, daConjuracao(c, [c]), SEM_DESENHO, [c], x);
      if (m || etiquetas) p.tocar.push({ id, magia: m, etiquetas, pronta: false, golpeada: false });
    }
    /** O que acontece com uma magia que já está no mapa: a sombra que chega, o tranco de quem foi contra o impulso, o golpe que o Véu sente. */
    const bater = (id: string, e: Efeito, v: Viva | undefined, antigo: boolean) => {
      if (!v) return;
      const uma = (marca: string, chave: string) => { if (v.avisados.has(marca)) return; v.avisados.add(marca); p.avisar.push({ id, chave, antigo }); };
      if (e.magia === ASSOMBRAR && e.susto) uma(`susto:${e.susto.rodada}:${e.susto.rumo}`, chaveDoSusto(sombraNaRodada(e, e.susto.rodada), e.susto.rumo * Math.PI / 180));
      if (e.magia === MANADA) for (const c of todas) if (c.tipo === "sofrer" && c.para && c.origem && conjuracaoDe(c.origem) === id && valeu(c)) uma(c.id, BATE_EM + c.para.tokenId);
      if (e.magia === VEU) for (const c of todas) if (c.sentem?.length && c.para && v.dentro.has(c.para.tokenId) && acabou(c) && !c.desfeita && !c.cancelada) uma(c.id, BATE_EM + c.para.tokenId);
      const nasceu = e.magia === LAPLACE ? todas.find((c) => c.id === id)?.em ?? 0 : 0;
      if (e.magia === LAPLACE) for (const c of todas) {
        const l = c.naAcao?.laplace;
        if (!l || c.de.tokenId !== e.em || c.desfeita || c.em < nasceu) continue;
        const [a, b] = (l.trilho ?? []).map((q) => x.mapa.get(q));
        if (l.modo === "antecipa") uma(c.id, ANTECIPA + c.id);
        else if (a && b && c.para) uma(c.id, chaveDoEvitado(c.id, c.para.tokenId, metros(a.centro), metros(b.centro)));
      }
    };
    for (const e of doMapa.values()) {
      const { id } = e;
      // Passou a aparecer para todos: muda de cara, sem instalar de novo.
      if ((e.magia === MINA || e.magia === CARGA_REMOTA) && vivas.has(id) && vivas.get(id)!.escolha !== e.escolha) { sumir(id); sozinhos.set(id, 0); }
      const v = vivas.get(id);
      if (v) {
        v.visto = true;
        if (e.pd !== null && v.pd !== null && e.pd < v.pd) p.golpear.push(id);
        v.pd = e.pd;
        // Quem a carrega saiu da vista: a magia vai junto.
        if ((e.magia === GIRATORIA && !x.mapa.has(e.de)) || (EM_ALGUEM.has(e.magia) && !e.lugar && e.em !== null && !x.mapa.has(e.em))) { sumir(id); sozinhos.set(id, 0); continue; }
        if (EM_GRUPO.has(e.magia)) {
          const dentro = dentroDe({ magia: e.magia, gente: e.gente, grupo: grupos.get(id) });
          // Quem saiu da magia sai da cena; o do Nublar pode voltar.
          for (const q of v.dentro) if (!dentro.has(q)) p.avisar.push({ id, chave: (e.magia === NUBLAR ? SAI : FIM_DE) + q, antigo: false });
          const novos = [...dentro].filter((q) => !v.dentro.has(q)), chegou = v.dentro.size > 0;
          if (e.magia === NUBLAR && chegou) for (const q of novos) p.avisar.push({ id, chave: ENTRA + q, antigo: false });
          v.dentro = dentro;
          bater(id, e, v, false);
          continue;
        }
        if (e.magia === ASSOMBRAR || e.magia === LAPLACE) { bater(id, e, v, false); continue; }
        if (e.magia !== TUNEL_ATENCIONAL) continue;
        const quem = ameacas(e, todas, x);
        for (const q of quem) if (!v.avisados.has(q)) { v.avisados.add(q); p.avisar.push({ id, chave: VOLTA + q, antigo: false }); }
        // O ataque foi desfeito: quem reapareceu volta a esmaecer.
        if ([...v.avisados].every((q) => quem.includes(q))) continue;
        sumir(id); sozinhos.set(id, 0);
      }
      if (e.discreta || esperando.has(id) || caladas.has(id)) continue;
      const tiro = id.includes(":") ? x.tiros?.get(id.slice(0, id.indexOf(":"))) : undefined;
      if (tiro === "espera") { jaVem.add(id); continue; }
      if (!primeira && !tocadas.has(id) && !tiro) {
        const desde = sozinhos.get(id) ?? agora;
        sozinhos.set(id, desde);
        if (agora - desde < DESENCONTRO_MS) { horas.push(desde + DESENCONTRO_MS); jaVem.add(id); continue; }
      }
      const f = { ...doEfeito(e), filhas: todas.filter((q) => q.grupo === id), grupo: grupos.get(id) }, m = desenhar(f, x);
      if (!m) continue;
      comecar(f, m, null, primeira || tiro !== "agora" || iniciados.has(id), e);
      iniciados.add(id);
      bater(id, e, vivas.get(id), true);
      if (e.magia === TUNEL_ATENCIONAL) for (const q of ameacas(e, todas, x)) { vivas.get(id)!.avisados.add(q); p.avisar.push({ id, chave: VOLTA + q, antigo: true }); }
    }
    for (const [id, v] of vivas) {
      if (doMapa.has(id)) continue;
      // Detonou: continua ali até a explosão aparecer.
      if (EXPLODE[v.magia] && todas.some((c) => c.origem === id && c.magia === EXPLODE[v.magia] && !tocadas.has(c.id) && !c.cancelada && !c.desfeita && agora - c.mudou - atraso < VELHO_MS)) { horas.push(agora + 500); continue; }
      if (v.visto || vistos.has(id) || agora - v.desde >= SEM_EFEITO_MS) {
        p.acabar.push(id); vivas.delete(id);
        if (v.magia === MURALHA && v.em) gastas.set(id, { em: v.em, desde: agora });
        // A última ação acabou: a imagem se desmonta e a máquina para.
        const fim = v.magia === ULTIMO_CICLO && v.em ? rotuloSolto(id, v.em, DESMONTA, { texto: "Inativa", tom: "ruim", icone: "alvo", magia: ULTIMO_CICLO }, x) : null;
        if (fim) p.tocar.push({ id, magia: null, etiquetas: fim, pronta: false, golpeada: false });
      } else horas.push(v.desde + SEM_EFEITO_MS);
    }
    // A Muralha se gastou contra uma magia: o arco vira para quem a lançou e quebra.
    for (const [id, g] of gastas) {
      const c = todas.find((q) => q.tipo === "repetir" && q.para?.tokenId === g.em && !q.cancelada && !golpes.has(q.id) && agora - q.mudou - atraso < GOLPE_MS * 2), alvo = x.mapa.get(g.em), l = c && x.mapa.get(c.de.tokenId);
      if (c && alvo) { golpes.add(c.id); gastas.delete(id); p.tocar.push({ id: `${id}:golpe`, magia: muralhaUsada({ de: l ? { id: c.de.tokenId, em: metros(l.centro), raio: l.raio } : null, alvo: { id: g.em, em: metros(alvo.centro), raio: alvo.raio } }), etiquetas: null, pronta: false, golpeada: false }); }
      else if (agora - g.desde > GOLPE_MS || doMapa.has(id)) gastas.delete(id);
    }
    // Os marcadores do Enlace: os dos jogadores todos veem, os dos PN só o narrador.
    const postos = new Map<string, Efeito>();
    for (const e of efeitos) if (e.magia === ENLACE && e.marca && e.em && !e.discreta && (x.narrador || x.doJogador?.(e.de))) postos.set(`${e.id}:marca:${e.marca.c.q},${e.marca.c.r}`, e);
    for (const id of marcas.keys()) if (!postos.has(id)) { p.acabar.push(id); marcas.delete(id); }
    for (const [id, e] of postos) {
      if (marcas.has(id)) continue;
      marcas.set(id, e.id);
      const { c, token, giro } = e.marca!, gente = efeitos.flatMap((q): Pessoa[] => { const l = q.magia === ENLACE && q.em && grupoDoEnlace(q) === grupoDoEnlace(e) ? x.mapa.get(q.em) : null; return l ? [{ id: q.em!, em: metros(l.centro), raio: l.raio }] : []; });
      p.tocar.push({ id, magia: marcador({ quem: e.em!, gente, em: metros(c), alvo: token ? { id: token, em: metros(c), raio: x.mapa.get(token)?.raio ?? 0.4356 } : null, giro: giro * Math.PI / 180 }), etiquetas: null, pronta: !enlaces.has(e.id), golpeada: false });
    }
    for (const e of efeitos) if (e.magia === ENLACE) enlaces.add(e.id);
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
