/**
 * O que o personagem tem à mão: armas, magias e itens da ficha, prontos
 * para a barra e para os cartões. Puro — não gasta nem rola nada.
 */

import { PA_DE_REPARAR, USOS_DO_KIT, ehKitDeReparo } from "./reparo";
import { itemDisplayName, semArmaBase } from "@/lib/character/itemDisplayName";
import { pecasNaMao, pecasNoChao } from "./arremessadas";
import { ARPAO_NO_PONTO, CONES, DANO_DA_EXPLOSIVA, DA_FLECHA, type Flecha, VERTENTE_DO_ARSENAL, ehExplosivo, flechaDe, paDeTirar, paDoSaque } from "./arsenalNoMapa";
import { type MagiaDoCombate, ESFERAS, cdDaVertente, cdDe, magiaDoCombate, noNivel, pedePainel, serveAoAliado, textoDe } from "./magias";
import {
  canonicalVertenteId, consumeAttackAmmo, getActionCost, getEquippedDefenseProfile, getAttackWeaponCandidates, getSpellDamageEffect, getSpellHealEffect, getVertenteLevel, isSpellLearned,
  municaoParaAtaque, resolveAttackDetails, resolveSpellResistance, type Character, type ItemContent, type SpellContent,
} from "@/lib/character";
import { deriveItemUseKind, getItemUseEffects, getItemUsePaCost } from "@/lib/character/itemUse";
import { ataqueCorpoACorpo } from "@/lib/character/attackWeapon";
import { disparosPossiveis, efeitoDaRajada, municaoPorDisparo, perfilDaRajada, reparteDaRajada, type EfeitoRajada } from "@/lib/character/rajada";
import { type Dispersao, dispersaoEm, weaponRangeAt } from "@/lib/character/weaponRange";
import type { DadosConsole } from "@/lib/console/dadosConsole";
import type { CategoriaAcaoToken } from "../dominio/targets";
import { ehLeve, motivoSemRecarga, municaoDoTiro, municoesDe, paDeSacar, perfisDeMunicao, recarregar, trocaDeMao } from "./bolsa";
import type { Efeito } from "./efeitos";
import type { EstadoDoCorpo } from "./estado";
import { AUTONOMIA_MAX, ESPECTRO, PROJETEIS_FANTASMA, autonomiaDe, comODado } from "./familias";
import { ARSENAL, armaDoArsenal, danoDaRajada, ehDeArremesso, ehProjetilFisico } from "./noAtaque";
import { type DadoExtra, maisNoDano } from "./troca";

export type Catalogos = Pick<DadosConsole, "items" | "spells" | "combatActions" | "regras"> & Partial<Pick<DadosConsole, "properties">>;

export type AtributoId = keyof Character["atributos"];
/** O que o cartão precisa para montar a conta de um ataque. */
export interface Golpe {
  /** `null` = desarmado. */
  armaInstanceId: string | null;
  /** Como a arma está sendo usada, quando ela também se arremessa. */
  modo?: string;
  atributo: AtributoId;
  pericia: string | null;
  corpoACorpo: boolean;
  /** Disparos que a munição paga; 1 = sem Rajada. `temRajada` diz se a arma tem a propriedade. */
  temRajada: boolean;
  disparosMax: number;
  municaoPorDisparo: number;
  rajada: (disparos: number, metros: number) => EfeitoRajada;
  /** Rede voltaica, Supressão incandescente: a arma reparte a Rajada entre alvos. */
  reparte?: { nome: string; regra: string } | null;
  dano: (disparos: number, metros: number, noGrupo?: number, escolhas?: readonly string[]) => string | null;
  /** A arma no catálogo: dela saem as habilidades. */
  modelo?: ItemContent | null;
  /** No Ataque Secundário o Corpo não entra no dano. */
  danoSemCorpo: string | null;
  leve: boolean;
  /** Penalidade da distância. */
  distancia: (metros: number) => number;
  /** O que a Dispersão da arma faz a esta distância. */
  dispersao?: (metros: number) => Dispersao | null;
  /** As Esferas suspensas: a Vertente entra no lugar do atributo e cada uma custa 1 PA. */
  esferas?: { efeitoId: string; vertente: number };
  /** Rajada Elemental: a Vertente no lugar do atributo. */
  elemental?: { vertente: number };
  /** O que o Arsenal pôs na mão. */
  materia?: { efeitoId: string; arremesso: boolean };
  /** Subtipo da arma à distância: diz se é projétil. */
  subtipo?: string | null;
  /** A munição do próximo disparo, quando é ela que atinge. */
  municaoId?: string | null;
  /** De que é o dano: cortante, perfurante. */
  tipoDano?: string | null;
  /** A flecha especial do próximo disparo. */
  flecha?: Flecha | null;
}

export interface Opcao {
  /** Chave única entre armas, magias e itens. */
  chave: string;
  categoria: CategoriaAcaoToken;
  /** O que o painel de ação espera: arma do inventário, magia ou item. */
  opcaoId: string;
  nome: string;
  pa: number | null;
  mana: number | null;
  /** "30/60 m", "Adjacente", "10 m". */
  alcance: string;
  /** Perícia e bônus, ou como o alvo resiste. */
  teste: string | null;
  dano: string | null;
  /** De que é o dano da magia; o da arma vem no golpe. */
  tipoDoDano?: string;
  municao: { atual: number; max: number } | null;
  tipo: string | null;
  /** Para escolher o desenho. */
  icone: { arma?: string; desarmado?: true; magia?: string; vertente?: string; item?: { nome: string; categoria: string } };
  /** Ajuda quem recebe: aparece no cartão do aliado. */
  apoio: boolean;
  /** Só em si mesmo. */
  pessoal: boolean;
  corpoACorpo: boolean;
  /** Cura, em texto curto. */
  efeito: string | null;
  /** PA de sacar, já somado em `pa`: paga antes de abrir o uso. */
  saque?: number;
  /** Para o Marcador de Colapso deste tipo. */
  estabiliza?: "corpo" | "mente";
  cabeA: (metros: number) => boolean;
  /** Só armas e Desarmado. */
  golpe?: Golpe;
  /** A mesma arma do outro jeito, na mão ou arremessada. Contra um alvo, só vem quando os dois alcançam. */
  outro?: Opcao;
  /** Magia que o combate conduz, com o nível de quem conjura na Vertente. */
  magia?: MagiaDoCombate & { naVertente: number };
  /** Nível de quem conjura, também nas magias que o combate não conduz. */
  naVertente?: number;
  /** O que gasta da munição da arma, quando não é um disparo comum. */
  cargas?: number;
  /** A arma não tem cargas que cheguem. */
  semCarga?: boolean;
  /** O modelo no catálogo, para armas e itens. */
  itemSlug?: string;
}
export interface Valor { id: string; nome: string; valor: number }
/** Com o atributo de sempre dela; o jogador pode trocar. */
export type PericiaDaFicha = Valor & { atributo: AtributoId };
export interface Arsenal { atributos: (Valor & { id: AtributoId })[]; pericias: PericiaDaFicha[]; magista: boolean; /** O que uma arma na mão faz no mapa em vez de disparar: um cone, um arpão numa superfície. */ noLugarDoDisparo: Opcao[]; /** Além de Esquivar: pede escudo inteiro ou arma de aparar na mão. */ defesas: ("bloquear" | "aparar")[]; armas: Opcao[]; desarmado: Opcao; magias: Opcao[]; acessoRapido: Opcao[]; mochila: Opcao[]; vertentes: string;
  /** A ordem escolhida para a barra; vazia = automática. */ ordem: readonly string[];
  /** O Kit de Reparo que a pessoa carrega: usos que restam e o PA de Reparar, já com o de sacar. */ kitDeReparo?: { id: string; usos: number; pa: number } | null;
  /** O que está à mão ou guardado, com o lugar; armas primeiro. */ objetos: Objeto[];
  /** Armas que caíram. */ noChao: { id: string; nome: string }[]; paraSacar: Record<"rapido" | "mochila", NaBolsa[]>; /** Armas que não estão cheias e têm munição. */ recargas: Recarga[]; /** As que não estão cheias e não têm com o que recarregar, com o motivo. */ semRecarga: Record<string, string> }
/** Uma linha de Sacar ou trocar. */
export interface NaBolsa { id: string; nome: string; icone: Opcao["icone"]; pa: number; faz: "troca" | "mao" | "usar"; /** O uso que vem junto. */ opcao: Opcao | null }
/** Um objeto do inventário e onde ele está. */
export interface Objeto { id: string; nome: string; icone: Opcao["icone"]; onde: string; naMao: boolean; /** Revestido, é ele que atinge o alvo: arma branca, arma lançada ou munição. */ atinge: boolean; quantidade: number }
export interface Recarga { id: string; nome: string; atual: number; max: number; pa: number; /** "da cartucheira", "do Acesso Rápido", "da mochila". */ origem: string; icone: Opcao["icone"] }

const ATRIBUTOS: [AtributoId, string][] = [["corpo", "Corpo"], ["mente", "Mente"], ["animo", "Ânimo"]];
const comSinal = (n: number) => `${n < 0 ? "–" : "+"}${Math.abs(n)}`;
/** O que a arma soma no teste, Atributo + Perícia, sem dizer quais: "+3". */
export const testeDaArma = (atributo: Pick<Valor, "valor">, pericia: Pick<Valor, "valor">): string => comSinal(atributo.valor + pericia.valor);
/** Quem tem Vertente rola também o Dado de Sobrecarga. */
export const ehMagista = (c: Pick<Character, "niveis_vertente" | "magias_aprendidas">) =>
  Object.values(c.niveis_vertente ?? {}).some((n) => typeof n === "number" && n > 0) || (c.magias_aprendidas?.length ?? 0) > 0;

const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o"]);
/** As magias são gravadas em caixa alta. */
export function nomeProprio(nome: string): string {
  if (nome !== nome.toUpperCase()) return nome;
  return nome.toLowerCase().split(" ").map((p, i) => (i && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(" ");
}

/** "10 metros (1 criatura)" → "10 m"; "Toque (…)" → "Toque". */
export function alcanceCurto(texto: string | null | undefined): string {
  const t = (texto ?? "").replace(/\s*[(,].*$/, "").trim();
  return t.replace(/(\d+)\s*metros?/gi, "$1 m");
}
const metrosDoTexto = (curto: string): number | null => {
  if (/^(toque|adjacente)$/i.test(curto)) return 1;
  const n = [...curto.matchAll(/(\d+) m/g)].map((m) => Number(m[1]));
  return n.length ? Math.max(...n) : null;
};

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const recupera = (e: { dado?: string; valor?: number; recurso?: unknown } | null) =>
  e && (e.dado ?? e.valor) != null ? `Recupera ${e.dado ?? e.valor} ${e.recurso === "pe" ? "PE" : "PV"}` : null;

function curaDoItem(item: ItemContent): string | null {
  const efeitos = (item.payloadAutomacao as { efeitos?: unknown } | null | undefined)?.efeitos;
  const cura = Array.isArray(efeitos) ? efeitos.find((e) => (e as { tipo?: string })?.tipo === "cura") as { dado?: string; valor?: number; recurso?: string } | undefined : undefined;
  return recupera(cura ?? null);
}

/** Um explosivo, um cone ou o arpão num ponto, com a mesma mira e o mesmo cartão das magias. */
function doArsenal(slug: string, o: Pick<Opcao, "chave" | "opcaoId" | "categoria" | "itemSlug" | "tipo" | "icone">, saque = 0): Opcao {
  const m = magiaDoCombate(slug)!, g = m.golpe;
  return {
    ...o, nome: m.nome, pa: m.pa + saque, mana: null, alcance: m.cone ? `cone de ${m.cone} m` : m.alcance === 1 ? "Adjacente" : `${m.alcance} m`, teste: m.teste ? (m.pontaria ? "Contra a defesa" : `${m.teste}, CD ${cdDe(m, 0)}`) : null,
    dano: g ? [g.dado, g.mais?.dado].filter(Boolean).join("+") : null, tipoDoDano: g?.tipo, municao: null, apoio: false, pessoal: false, corpoACorpo: m.alcance === 1, efeito: m.resumo ? textoDe(m.resumo, 0, { nivel: 0 }) : null,
    cabeA: (d) => d <= m.alcance + (m.deMim ? 0 : m.raio ?? 0), magia: { ...m, naVertente: 0 },
  };
}
export const doArsenalNoMapa = (o: Pick<Opcao, "magia">): boolean => o.magia?.vertente === VERTENTE_DO_ARSENAL;
/** O que se escolhe com a mira de magia: as magias e o que o Arsenal faz no mapa. */
export const comMira = (a: Arsenal): Opcao[] => [...a.magias, ...a.noLugarDoDisparo, ...[...a.acessoRapido, ...a.mochila].filter(doArsenalNoMapa)];

const SEM_EFEITO: EfeitoRajada = { penalidade: 0, dispensa: null, regra: null, bonusPorDisparo: 0 };
export function montarArsenal(c: Character, cat: Catalogos, corpo?: Pick<EstadoDoCorpo, "caidas" | "naMao"> & { /** Os projéteis da Espectro, por arma. */ projeteis?: Record<string, number> }): Arsenal {
  const caidas = corpo?.caidas ?? [], naMao = corpo?.naMao ?? [], porSlug = new Map(cat.items.map((i) => [i.slug, i]));
  const atacar = cat.combatActions.find((a) => a.slug === "atacar" || a.id === "atacar");
  const custoDoAtaque = (atacar && getActionCost(atacar).pa) ?? 2;
  const partes = (id: string | null) => {
    if (!id) return null;
    const def = cat.regras?.pericias.find((p) => p.id === id);
    const atributo = (def?.atributo_primario ?? "corpo") as keyof Character["atributos"];
    return { atributo: { valor: Math.trunc(c.atributos[atributo] ?? 0) }, pericia: { nome: def?.nome ?? maiuscula(id), valor: Math.trunc(c.pericias?.[id] ?? 0) } };
  };
  const daArma = (id: string | null) => { const x = partes(id); return x && testeDaArma(x.atributo, x.pericia); };
  const pericia = (id: string | null) => { const x = partes(id); return x && `${x.pericia.nome} ${comSinal(x.atributo.valor + x.pericia.valor)}`; };

  const ataques = getAttackWeaponCandidates(c, cat.items).filter((x) => { const i = x.instanceId && c.inventario?.find((y) => y.id === x.instanceId); return !i || pecasNaMao(caidas, i) > 0; }).map((x): Opcao => {
    const modelo = cat.items.find((i) => i.slug === x.itemSlug) ?? null, [principal, segundo] = modelo?.modosAtaque ?? [];
    const emUso = (modo: string | undefined): Opcao => {
      const r = atacar ? resolveAttackDetails(c, atacar, modelo, modo) : null;
      const a = modelo?.alcance;
      const perto = !modelo || modo === "corpo_a_corpo" || (!modo && a?.tipo === "adjacente");
      const espectro = modelo?.slug === ESPECTRO, autonomia = espectro ? corpo?.projeteis?.[x.instanceId ?? ""] ?? PROJETEIS_FANTASMA : autonomiaDe(c.inventario?.find((i) => i.id === x.instanceId)), tiros = x.instanceId && modelo?.usesAmmunition ? municaoParaAtaque(c, cat.items, x.instanceId) : autonomia;
      const perfil = perfilDaRajada(modelo, modo), porDisparo = municaoPorDisparo(modelo);
      const daMao = !perto && modelo && !modelo.usesAmmunition && ehDeArremesso(modelo.subtipo) ? c.inventario?.find((i) => i.id === x.instanceId) : undefined, naMaoAinda = daMao ? pecasNaMao(caidas, daMao) : null;
      const flecha = !perto && modelo?.usesAmmunition && x.instanceId ? flechaDe(consumeAttackAmmo(c, [modelo], { weaponInstanceId: x.instanceId }).consumedFlechaSlug) : null;
      return {
        chave: `arma:${x.instanceId ?? "desarmado"}`, categoria: "atacar", opcaoId: x.instanceId ?? "__desarmado__",
        nome: modelo ? semArmaBase(x.nome) : "Desarmado", pa: custoDoAtaque, mana: null,
        alcance: perto ? (a?.estendidoM && a.estendidoM > 1 ? `${a.estendidoM} m` : "Adjacente")
          : [a?.eficazM, a?.maxM].filter((n, i, l) => n != null && l.indexOf(n) === i).join("/") + (a?.eficazM ?? a?.maxM ? " m" : ""),
        teste: daArma(r?.skill ?? null), dano: flecha === "explosiva" ? DANO_DA_EXPLOSIVA : r?.danoBase ?? null,
        municao: autonomia !== null ? { atual: autonomia, max: espectro ? PROJETEIS_FANTASMA : AUTONOMIA_MAX } : tiros !== null && modelo?.municaoMax ? { atual: tiros, max: modelo.municaoMax } : null,
        tipo: null, itemSlug: modelo?.slug, icone: modelo ? { arma: x.nome } : { desarmado: true }, apoio: false, pessoal: false, corpoACorpo: perto, efeito: null,
        cabeA: (m) => (modelo ? weaponRangeAt(modelo, m, modo).allowed : m <= 1),
        golpe: {
          armaInstanceId: modelo ? x.instanceId ?? null : null, ...(modo ? { modo } : {}), atributo: (r?.attribute ?? "corpo") as AtributoId, pericia: r?.skill ?? null,
          corpoACorpo: !modelo || ataqueCorpoACorpo(modelo, modo), temRajada: !!perfil, disparosMax: disparosPossiveis(perfil?.max ?? 1, naMaoAinda ?? tiros, porDisparo), municaoPorDisparo: porDisparo,
          rajada: (n, m) => efeitoDaRajada(perfil, n, m), reparte: perfil ? reparteDaRajada(modelo) : null,
          modelo,
          dano: (n, m, noGrupo = n, escolhas = []) => (atacar ? resolveAttackDetails(c, atacar, comODado(modelo, m, escolhas), modo, { disparos: n, bonusPorDisparo: efeitoDaRajada(perfil, noGrupo, m).bonusPorDisparo }).danoBase : null),
          distancia: (m) => (modelo ? weaponRangeAt(modelo, m, modo).penalty : 0), dispersao: (m) => dispersaoEm(modelo, m, modo), leve: ehLeve(modelo), subtipo: modelo?.subtipo ?? null, municaoId: modelo?.usesAmmunition && x.instanceId && ehProjetilFisico(modelo.subtipo) ? municaoDoTiro(c, modelo, x.instanceId) : null, tipoDano: r?.subtipoDano ?? modelo?.subtiposDanoPossiveis?.[0] ?? r?.tipoDano ?? null,
          danoSemCorpo: atacar ? resolveAttackDetails({ atributos: { ...c.atributos, corpo: 0 } }, atacar, modelo, modo).danoBase : null,
          ...(flecha ? { flecha } : {}), ...(flecha === "explosiva" ? { dano: () => DANO_DA_EXPLOSIVA, danoSemCorpo: DANO_DA_EXPLOSIVA, tipoDano: "igneo", dispersao: () => null } : {}),
        },
      };
    };
    return { ...emUso(principal?.id), ...(segundo ? { outro: emUso(segundo.id) } : {}) };
  });

  const magias = cat.spells.filter((s) => s.status === "published" && isSpellLearned(c, s.slug)).map((s: SpellContent): Opcao => {
    const e = s.estatisticas, curto = alcanceCurto(e.alcanceTexto), max = metrosDoTexto(curto);
    const nivel = getVertenteLevel(c, s.vertente), cd = resolveSpellResistance(s, nivel)?.cd ?? null;
    const dano = getSpellDamageEffect(s), cura = recupera(getSpellHealEffect(s));
    const m = magiaDoCombate(s.slug), pessoal = m ? m.uso === "movimento" : /^pessoal$/i.test(curto);
    if (m) {
      const linha = noNivel(m, 1);
      return {
        chave: `magia:${s.slug}`, categoria: "conjurar", opcaoId: s.slug, nome: m.nome, pa: m.pa, mana: linha.mana, alcance: m.niveis ? `até ${noNivel(m, Math.min(m.niveis.length, Math.max(1, nivel ?? 1))).alcance} m` : curto, magia: { ...m, naVertente: Math.max(1, nivel ?? 1) },
        teste: m.teste ? `${m.teste}, CD ${cdDaVertente(nivel ?? 1)}` : null, dano: m.dano || m.golpe ? `${m.dano ?? m.golpe!.dado}+${nivel ?? 1}` : null, tipoDoDano: m.golpe?.tipo ?? m.tipoDoDano, municao: null, tipo: e.tipo_magia ? maiuscula(e.tipo_magia.toLowerCase()) : null,
        icone: { magia: s.slug, vertente: canonicalVertenteId(s.vertente) }, apoio: m.uso === "apoio", pessoal, corpoACorpo: m.alcance === 1, efeito: m.resumo ? textoDe(m.resumo, 0, { nivel: nivel ?? 1 }) : null,
        ...(m.ataque ? { golpe: {
          armaInstanceId: null, atributo: "mente" as const, pericia: "pontaria", corpoACorpo: false, temRajada: false, disparosMax: 1, municaoPorDisparo: 1, distancia: () => 0, danoSemCorpo: null, leve: false, subtipo: "energia",
          rajada: () => SEM_EFEITO, dano: () => danoDaRajada(0, Math.max(1, nivel ?? 1)), elemental: { vertente: Math.max(1, nivel ?? 1) },
        } } : {}),
        // O nível mais alto que dá para empregar é o que chega mais longe.
        cabeA: (d) => d <= Math.max(1, noNivel(m, Math.max(1, nivel ?? 1)).alcance),
      };
    }
    return {
      chave: `magia:${s.slug}`, categoria: "conjurar", opcaoId: s.slug, naVertente: Math.max(1, nivel ?? 1), nome: nomeProprio(s.nome), pa: e.custo_pa, mana: e.custo_mana, alcance: curto,
      teste: cd !== null ? `Resistir, CD ${cd}` : e.periciaTeste ? pericia(e.periciaTeste) : null,
      dano: dano ? String(dano.dado ?? dano.valor) : null, municao: null, tipo: e.tipo_magia ? maiuscula(e.tipo_magia.toLowerCase()) : null,
      icone: { magia: s.slug, vertente: canonicalVertenteId(s.vertente) },
      apoio: !pessoal && (!!cura || /suporte/i.test(e.tipo_magia)), pessoal, corpoACorpo: max === 1, efeito: cura,
      cabeA: (m) => max === null || m <= max,
    };
  });

  const kit = (c.inventario ?? []).find((i) => ehKitDeReparo(i.itemSlug) && i.quantidade > 0 && i.estado !== "abrigo");
  const kitDeReparo = kit ? { id: kit.id, usos: kit.cargasAtual ?? USOS_DO_KIT, pa: PA_DE_REPARAR + paDoSaque(kit.estado, naMao.includes(kit.id), PA_DE_REPARAR) } : null;
  const itens = (c.inventario ?? []).flatMap((i): (Opcao & { rapido: boolean })[] => {
    const m = cat.items.find((x) => x.slug === i.itemSlug), uso = m && deriveItemUseKind(m);
    if (!m || !uso || i.quantidade <= 0 || i.estado === "abrigo") return [];
    const max = m.alcanceArremessoMetros ?? 1, nome = itemDisplayName(i, m), sacado = naMao.includes(i.id), uso1 = getItemUsePaCost(m);
    if (ehExplosivo(m.slug)) return [{ ...doArsenal(m.slug, { chave: `item:${i.id}`, opcaoId: i.id, categoria: "item", itemSlug: m.slug, tipo: i.quantidade > 1 ? `${i.quantidade} un.` : null, icone: { item: { nome, categoria: m.categoria } } }, paDeTirar(i.estado, sacado)), nome, rapido: sacado || i.estado !== "mochila" }];
    const saque = uso1 === null ? 0 : paDoSaque(i.estado, sacado, uso1);
    return [{
      chave: `item:${i.id}`, categoria: "item", opcaoId: i.id, itemSlug: m.slug, nome, pa: uso1 === null ? null : uso1 + saque, mana: null, saque,
      alcance: m.alcanceArremessoMetros != null ? `${m.alcanceArremessoMetros} m` : "Adjacente", teste: null, dano: null, municao: null,
      tipo: i.quantidade > 1 ? `${i.quantidade} un.` : null, icone: { item: { nome, categoria: m.categoria } }, apoio: uso === "pharmacy", pessoal: false,
      corpoACorpo: max <= 1, efeito: curaDoItem(m), estabiliza: queEstabiliza(m), cabeA: (d) => d <= max, rapido: sacado || i.estado !== "mochila",
    }];
  });

  const noLugarDoDisparo = ataques.flatMap((o): Opcao[] => {
    const cone = CONES[o.itemSlug ?? ""], slug = cone?.magia ?? (o.golpe?.flecha === "arpao" ? ARPAO_NO_PONTO : null);
    return slug ? [{ ...doArsenal(slug, { chave: `${o.chave}:${cone ? "cone" : "ponto"}`, opcaoId: o.opcaoId, categoria: "atacar", itemSlug: o.itemSlug, tipo: null, icone: o.icone }), cargas: cone?.cargas ?? 1, semCarga: (o.municao?.atual ?? 0) < (cone?.cargas ?? 1) }] : [];
  });
  const paraSacar = (de: "acesso_rapido" | "mochila"): NaBolsa[] => (c.inventario ?? []).flatMap((i): (NaBolsa & { ordem: number })[] => {
    const m = porSlug.get(i.itemSlug), mao = m?.categoria === "arma" || m?.categoria === "escudo", opcao = itens.find((x) => x.opcaoId === i.id) ?? null;
    if (i.estado !== de || !m || i.quantidade <= 0 || naMao.includes(i.id) || !(mao || opcao)) return [];
    const nome = itemDisplayName(i, m), emSi = !mao && opcao!.apoio && opcao!.pa !== null && opcao!.pa - (opcao!.saque ?? 0) === 1 && !opcao!.estabiliza;
    return [{ id: i.id, nome: semArmaBase(nome), icone: m.categoria === "arma" ? { arma: nome } : { item: { nome, categoria: m.categoria } }, pa: paDeSacar(de), faz: mao ? (trocaDeMao(c, i.id, porSlug) ? "troca" : "mao") : emSi ? "usar" : "mao", opcao: emSi ? opcao : null, ordem: mao ? 0 : 1 }];
  }).sort((a, b) => a.ordem - b.ordem).map(({ ordem: _ordem, ...x }) => x);
  const objetos = (c.inventario ?? []).flatMap((i): (Objeto & { ordem: number })[] => {
    const m = porSlug.get(i.itemSlug), lugar = naMao.includes(i.id) ? 0 : ["empunhado", "acesso_rapido", "mochila"].indexOf(i.estado);
    if (!m || lugar < 0 || i.quantidade <= 0 || caidas.includes(i.id)) return [];
    const nome = itemDisplayName(i, m), arma = m.categoria === "arma";
    return [{ id: i.id, nome: semArmaBase(nome), icone: arma ? { arma: nome } : { item: { nome, categoria: m.categoria } }, onde: ["Na mão", "Acesso Rápido", "Mochila"][lugar], naMao: lugar === 0, atinge: arma ? !m.subtipo || ehDeArremesso(m.subtipo) : m.categoria === "municao" && m.subtipo !== "Célula", quantidade: i.quantidade, ordem: lugar + (arma ? 0 : m.categoria === "municao" ? 3 : 6) }];
  }).concat(municoesDe(c).flatMap((x) => {
    // Só arma que usa munição; a carga de uma arma de energia sai como feixe, sem o que revestir.
    const i = c.inventario!.find((y) => y.id === x.doItem)!, m = porSlug.get(i.itemSlug);
    if (caidas.includes(i.id) || !["empunhado", "acesso_rapido", "mochila", "equipado"].includes(i.estado) || (!i.aljava && !(m?.categoria === "arma" && m.usesAmmunition && ehProjetilFisico(m.subtipo)))) return [];
    return [{ id: x.id, nome: x.nome, icone: { item: { nome: x.nome, categoria: "municao" } }, onde: x.onde, naMao: false, atinge: true, quantidade: x.quantidade, ordem: 3 }];
  })).sort((a, b) => a.ordem - b.ordem).map(({ ordem: _ordem, ...x }) => x);
  const perfis = perfisDeMunicao(cat.items), recargas = ataques.flatMap((o): Recarga[] => {
    const inst = c.inventario?.find((i) => i.id === o.opcaoId), m = inst && porSlug.get(inst.itemSlug), r = inst && m ? recarregar(c, inst.id, m, perfis) : null;
    return r ? [{ id: inst!.id, nome: o.nome, atual: autonomiaDe(inst) ?? inst!.municaoAtual ?? 0, max: m!.municaoMax ?? AUTONOMIA_MAX, pa: r.pa, origem: r.origem, icone: o.icone }] : [];
  });
  const semRecarga = Object.fromEntries(ataques.flatMap(({ opcaoId: id }) => {
    const inst = c.inventario?.find((i) => i.id === id), m = inst && porSlug.get(inst.itemSlug);
    return inst && m && ((autonomiaDe(inst) ?? AUTONOMIA_MAX) < AUTONOMIA_MAX || (m.municaoMax && (inst.municaoAtual ?? 0) < m.municaoMax)) && !recargas.some((r) => r.id === id) ? [[id, motivoSemRecarga(c, id, m, perfis)]] : [];
  }));

  const nomes = [...new Set(magias.map((x) => x.icone.vertente!))].map((id) => {
    const rotulo = cat.spells.find((s) => canonicalVertenteId(s.vertente) === id)?.vertente_label ?? maiuscula(id), n = getVertenteLevel(c, id);
    return n === null ? rotulo : `${rotulo} ${n}`;
  });
  return {
    atributos: ATRIBUTOS.map(([id, nome]) => ({ id, nome, valor: Math.trunc(c.atributos[id] ?? 0) })),
    pericias: (cat.regras?.pericias ?? []).map((p) => ({ id: p.id, nome: p.nome, valor: Math.trunc(c.pericias?.[p.id] ?? 0), atributo: ATRIBUTOS.find(([a]) => a === p.atributo_primario)?.[0] ?? "corpo" })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    magista: ehMagista(c), noLugarDoDisparo,
    defesas: [
      ...((getEquippedDefenseProfile(c, cat.items).escudo?.pdAtual ?? 0) > 0 ? ["bloquear" as const] : []),
      ...((c.inventario ?? []).some((i) => i.estado === "empunhado" && !caidas.includes(i.id) && cat.items.find((x) => x.slug === i.itemSlug)?.propertySlugs.includes("aparar")) ? ["aparar" as const] : []),
    ],
    armas: ataques.filter((x) => !x.icone.desarmado), desarmado: ataques.find((x) => x.icone.desarmado)!, magias,
    acessoRapido: itens.filter((x) => x.rapido), mochila: itens.filter((x) => !x.rapido), vertentes: nomes.length <= 2 ? nomes.join(" · ") : "",
    ordem: c.atalhos_combate ?? [], objetos, kitDeReparo,
    noChao: (c.inventario ?? []).filter((i) => i.estado === "empunhado").flatMap((i) => { const x = caidas.includes(i.id) ? i.id : pecasNoChao(caidas, i.id)[0]; return x ? [{ i, x }] : []; }).map(({ i, x }) => ({ id: x, nome: itemDisplayName(i, porSlug.get(i.itemSlug)) })),
    paraSacar: { rapido: paraSacar("acesso_rapido"), mochila: paraSacar("mochila") }, recargas, semRecarga,
  };
}

/** O Kit de Estabilização diz qual marcador ele para. */
function queEstabiliza(m: ItemContent): "corpo" | "mente" | undefined {
  const x = getItemUseEffects(m).find((e) => e.tipo === "estabilizar")?.pausa_marcador;
  return typeof x !== "string" ? undefined : x.includes("fisico") ? "corpo" : x.includes("mental") ? "mente" : undefined;
}

export const VAGAS = 6;
/** Aceita só chaves de armas, magias e itens, sem repetir. */
export const lerAtalhos = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length <= 120 && /^(arma|magia|item):/.test(x)))].slice(0, VAGAS) : []);
/** O que a barra mostra: a ordem escolhida, e o que faltar vem da ordem automática. */
export function atalhosDaBarra(a: Arsenal): Opcao[] {
  if (!a.ordem.length) return atalhosAutomaticos(a);
  const todas = [...a.armas, ...a.noLugarDoDisparo, a.desarmado, ...a.magias, ...a.acessoRapido, ...a.mochila], resto = atalhosAutomaticos(a).filter((o) => !a.ordem.includes(o.chave));
  const lista = a.ordem.flatMap((chave) => { const o = todas.find((x) => x.chave === chave) ?? resto.shift(); return o ? [o] : []; });
  return [...lista, ...resto].slice(0, VAGAS);
}
/** Põe uma opção numa vaga; quem estava lá troca de lugar com ela, ou sai da barra. */
export function porNoAtalho(chaves: readonly string[], chave: string, vaga: number): string[] {
  const l = [...chaves], j = l.indexOf(chave), i = Math.min(vaga, l.length - (j >= 0 ? 1 : 0));
  if (j >= 0) l[j] = l[i];
  l[i] = chave;
  return l.slice(0, VAGAS);
}
/** Sem escolha: até três armas, duas magias e um item; o que sobrar de um vai para os outros, nesta ordem. */
function atalhosAutomaticos(a: Arsenal): Opcao[] {
  const grupos = [a.armas, a.magias.filter((m) => m.magia?.uso !== "reacao"), a.acessoRapido], cota = [3, 2, 1].map((n, i) => Math.min(n, grupos[i].length));
  for (let i = 0; i < grupos.length; i++) {
    const livre = VAGAS - cota.reduce((s, n) => s + n, 0);
    cota[i] += Math.min(livre, grupos[i].length - cota[i]);
  }
  return grupos.flatMap((g, i) => g.slice(0, cota[i]));
}

/** Na mão ou arremessada: contra um alvo, o jeito que alcança. Quando os dois alcançam, começa no corpo a corpo e o outro fica para escolher. */
export function noAlcance({ outro, ...um }: Opcao, metros: number): Opcao {
  const [a = um, b] = [um, ...(outro ? [outro] : [])].filter((x) => x.cabeA(metros)).sort((x, y) => Number(y.corpoACorpo) - Number(x.corpoACorpo));
  return b ? { ...a, outro: b } : a;
}
/** Até quantos metros o golpe vai sem penalidade; `null` = a esta distância ainda não há. */
export function fimDoEficaz(g: Pick<Golpe, "distancia"> | null | undefined, metros: number): number | null {
  if (!g || !(g.distancia(metros) < 0)) return null;
  let m = Math.ceil(metros) - 1;
  while (m > 0 && g.distancia(m) < 0) m--;
  return m;
}
/** A mesma opção no jeito escolhido no cartão. */
export function noModo(o: Opcao, modo: string | null): Opcao {
  const { outro, ...um } = o;
  return modo && outro?.golpe?.modo === modo ? { ...outro, outro: um } : o;
}
/** O que a flecha especial soma ao dano. */
export const extraDaFlecha = (g: Pick<Golpe, "flecha">): DadoExtra[] => { const x = g.flecha && DA_FLECHA[g.flecha]?.extra; return x ? [{ nome: x, sinal: 1, lados: 6, mod: 0, efeitoId: null }] : []; };
/** Contra um alvo: o que alcança vem antes; ao lado, o corpo a corpo primeiro. */
export function opcoesContra(a: Arsenal, metros: number): { opcao: Opcao; fora: boolean }[] {
  const perto = metros <= 1;
  const todas = [...a.armas.map((o) => noAlcance(o, metros)), ...a.noLugarDoDisparo, a.desarmado, ...a.magias.filter((m) => (m.magia ? m.magia.uso === "alvo" : !m.pessoal && !m.apoio)), ...a.acessoRapido.filter((i) => !i.apoio && !i.magia?.escolhas)]
    .map((opcao, i) => ({ opcao, fora: !opcao.cabeA(metros), i, frente: opcao.categoria === "atacar" ? (perto === opcao.corpoACorpo || (opcao.corpoACorpo && opcao.cabeA(metros)) ? 0 : 1) : 2 }));
  return todas.sort((x, y) => Number(x.fora) - Number(y.fora) || x.frente - y.frente || x.i - y.i).map(({ opcao, fora }) => ({ opcao, fora }));
}
/** Para um aliado: só o que ajuda e alcança. */
export const opcoesDeApoio = (a: Arsenal, metros: number): Opcao[] => [...a.magias, ...a.acessoRapido].filter((o) => (o.magia ? serveAoAliado(o.magia) : o.apoio) && o.cabeA(metros));
/** Em si mesmo, no cartão do personagem. */
export const opcoesEmSi = (a: Arsenal): Opcao[] => [...a.acessoRapido.filter((o) => o.apoio), ...a.magias.filter((m) => m.pessoal && !m.magia)];
/** As magias no cartão de quem conjura: o que vai para o mapa, para um objeto ou para si. */
export const magiasNoCartao = (a: Arsenal): Opcao[] => a.magias.filter((o) => o.magia && (o.magia.uso === "apoio" || o.magia.uso === "movimento" || pedePainel(o.magia)));

/** As Esferas de Impacto que ainda pairam em volta de quem conjurou. */
export const esferasSuspensas = (efeitoId: string, quantas: number, vertente: number): Opcao => ({
  chave: "esferas", categoria: "conjurar", opcaoId: ESFERAS, nome: "Esferas de Impacto", pa: 1, mana: null, alcance: "12 m", teste: `${quantas} ${quantas > 1 ? "suspensas" : "suspensa"}`, dano: `1d4+${vertente}`, municao: null, tipo: null,
  icone: { magia: ESFERAS, vertente: "cinetica" }, apoio: false, pessoal: false, corpoACorpo: false, efeito: null, cabeA: (d) => d <= 12,
  golpe: {
    armaInstanceId: null, atributo: "corpo", pericia: "pontaria", corpoACorpo: false, temRajada: quantas > 1, disparosMax: quantas, municaoPorDisparo: 1, distancia: () => 0, danoSemCorpo: null, leve: false,
    rajada: () => ({ penalidade: 0, dispensa: "Ignora cobertura parcial", regra: null, bonusPorDisparo: 0 }), dano: (n) => `${n}d4+${vertente}`, esferas: { efeitoId, vertente },
  },
});

/** A arma que o Arsenal pôs na mão; a Lança também se arremessa. */
export function daMateria(e: Efeito | null, corpo: number, luta: number, pontaria: number): Opcao[] {
  const a = armaDoArsenal(e);
  if (!e || !a) return [];
  const uma = (arremesso: boolean): Opcao => {
    const longe = arremesso ? a.arremesso! : null, max = longe?.max ?? a.metros;
    return {
      chave: "materia", categoria: "atacar", opcaoId: `${ARSENAL}:${e.id}`, nome: a.nome, pa: 2, mana: null, alcance: longe ? `${longe.eficaz}/${longe.max} m` : a.metros > 1 ? `${a.metros} m` : "Adjacente",
      teste: testeDaArma({ valor: corpo }, { valor: arremesso ? pontaria : luta }), dano: maisNoDano(a.dado, corpo), municao: null, tipo: null, icone: { magia: ARSENAL, vertente: "material" }, apoio: false, pessoal: false, corpoACorpo: !arremesso, efeito: null, cabeA: (m) => m <= max,
      golpe: {
        armaInstanceId: null, modo: arremesso ? "arremesso" : "corpo_a_corpo", atributo: "corpo", pericia: arremesso ? "pontaria" : "luta", corpoACorpo: !arremesso, temRajada: false, disparosMax: 1, municaoPorDisparo: 1, danoSemCorpo: a.dado, leve: false, subtipo: arremesso ? "ARMAS BRANCAS" : null, tipoDano: a.subtipo,
        distancia: (m) => (longe && m > longe.eficaz ? -2 : 0), rajada: () => SEM_EFEITO, dano: () => maisNoDano(a.dado, corpo), materia: { efeitoId: e.id, arremesso },
      },
    };
  };
  return [{ ...uma(false), ...(a.arremesso ? { outro: uma(true) } : {}) }];
}
