/**
 * A descrição completa de uma magia, arma ou item, arrumada para a janela
 * de leitura: fichas curtas em cima, parágrafos embaixo. Puro.
 */

import { nomeDoDano } from "./troca";
import type { ItemContent, SpellContent } from "@/lib/character";
import { itemDescription } from "@/lib/character/itemDescription";
import { emBlocos } from "@/features/ficha/console/blocosDeRegra";
import type { Catalogos, Opcao } from "./arsenal";
import { cdDaVertente } from "./magias";

export type BlocoDaDescricao =
  /** `sb` abre com a ambientação, `pg` é regra e `li` é item. */
  | { c: "sb" | "pg" | "li"; b?: string; t: string }
  | { cabeca: string[]; linhas: string[][] };
export interface Descricao { tipo: string; fichas: [string, string][]; blocos: BlocoDaDescricao[] }

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const emMetros = (s: string) => s.replace(/\b(\d+) metros?\b/g, "$1 m");
const limpo = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*`]/g, "").replace(/\s+/g, " ").trim();
const ROTULO = /^([A-ZÀ-Ú][^:.]{1,38}): (.+)$/;

/** Com colunas de frases, a tabela não cabe na janela: cada linha vira um item. */
const LARGA = 34;
function tabela(linhas: string[][]): BlocoDaDescricao[] {
  const [cabeca, ...resto] = linhas.map((l) => l.map(limpo));
  if (!resto.some((l) => l.some((c) => c.length > LARGA))) return [{ cabeca, linhas: resto.map((l) => l.map(emMetros)) }];
  return resto.map((l) => ({ c: "li", b: l[0], t: l.slice(1).flatMap((v, i) => (v && v !== "—" ? [i === 0 ? v : `${cabeca[i + 1]}: ${emMetros(v)}`] : [])).join("\n") }));
}

export function blocosDe(texto: string): BlocoDaDescricao[] {
  const paragrafo = (cru: string, item: boolean): BlocoDaDescricao => {
    const t = limpo(cru), m = ROTULO.exec(t);
    return m && item ? { c: "li", b: m[1], t: maiuscula(m[2]) } : { c: item ? "li" : "pg", t };
  };
  return emBlocos(texto).flatMap((b): BlocoDaDescricao[] => {
    if (b.tipo === "divisor") return [];
    if (b.tipo === "titulo") return [{ c: "pg", b: maiuscula(limpo(b.texto).toLowerCase()), t: "" }];
    if (b.tipo === "tabela") return tabela(b.linhas);
    if (b.tipo === "lista") return b.itens.map((i) => paragrafo(i.texto, true));
    return [paragrafo(b.linhas.join(" "), false)];
  }).filter((b) => "cabeca" in b || b.t || b.b);
}

/** "8 metros (esfera ◎, 4 m de raio)" → alcance e área, cada um na sua linha. */
export function alcanceEArea(texto: string): [string, string][] {
  const m = /^([^(]+?)\s*(?:\((.*)\))?$/.exec(texto.trim());
  if (!m) return texto.trim() ? [["Alcance", emMetros(texto.trim())]] : [];
  const x = (m[2] ?? "").replace(/\s*[◎—◢⊙◁□▢▭]\s*/g, " ").replaceAll(" ,", ",").replace(/ {2,}/g, " ").replaceAll(") ou (", " ou ").trim();
  return [["Alcance", emMetros(m[1])], ...(x ? [[/esfera|cone|aura|cubo|raio|área|domo|parede/i.test(x) ? "Área" : "Alvo", maiuscula(emMetros(x))] as [string, string]] : [])];
}

function daMagia(s: SpellContent, naVertente: number): Descricao | null {
  const texto = s.descricao_longa?.trim() || s.descricao_curta?.trim();
  if (!texto) return null;
  const e = s.estatisticas, blocos = blocosDe(texto), abre = blocos[0];
  if (abre && !("cabeca" in abre) && abre.c === "pg" && blocos.length > 1) abre.c = "sb";
  return {
    tipo: [e.tipo_magia ? maiuscula(e.tipo_magia.toLowerCase()) : null, `${s.vertente_label ?? maiuscula(s.vertente)} ${e.nivel}`].filter(Boolean).join(" · "),
    fichas: [
      ...alcanceEArea(e.alcanceTexto ?? ""), ...(e.duracaoTexto ? [["Duração", emMetros(e.duracaoTexto)] as [string, string]] : []),
      ...(/\bsua \W*CD\b/i.test(texto) ? [["Sua CD", String(cdDaVertente(naVertente))] as [string, string]] : []),
    ],
    blocos,
  };
}

/** "ARMAS DE FOGO" e leve → "Arma de fogo leve". */
export function classeDaArma(m: Pick<ItemContent, "subtipo" | "porteNoLivro" | "classePorte" | "linha">): string {
  const porte = m.porteNoLivro ?? (m.classePorte === "media" ? "média" : m.classePorte);
  const secao = m.linha ?? m.subtipo ?? "", tipo = /^armas /i.test(secao) ? secao.toLowerCase().replace(/^armas/, "Arma").replace(/^Arma brancas$/, "Arma branca") : "Arma";
  return porte ? `${tipo} ${porte}` : tipo;
}

/** "1d8 perfurante"; quando quem ataca escolhe, "cortante ou perfurante". */
export function danoDaArma(m: Pick<ItemContent, "subtipoDano" | "subtiposDanoPossiveis" | "tipoDano">, o: Pick<Opcao, "dano">): string | null {
  if (!o.dano) return null;
  const tipos = m.subtipoDano ? [m.subtipoDano] : m.subtiposDanoPossiveis.length ? m.subtiposDanoPossiveis : m.tipoDano ? [m.tipoDano] : [];
  return [o.dano, tipos.map(nomeDoDano).join(" ou ")].filter(Boolean).join(" ");
}

const CAMPOS_DA_FICHA = /^(dano|mãos|ocultável|encaixes|kit|quantidade|munição|cargas|célula|propriedades|alcance|módulos compatíveis|espaços|raridade|preço)$/i;
/** "**Controle Deadlock:** Suas Rajadas…": o que é próprio da arma, fora os campos da ficha. */
export const habilidadesDe = (m: Pick<ItemContent, "descricao_longa">): BlocoDaDescricao[] =>
  (m.descricao_longa ?? "").split(/\n\s*\n/).flatMap((p): BlocoDaDescricao[] => { const h = /^\*\*([^*:]{2,60}):\*\*\s*([\s\S]+)$/.exec(p.trim()); return h && !CAMPOS_DA_FICHA.test(h[1]) ? [{ c: "li", b: limpo(h[1]), t: limpo(h[2]) }] : []; });

function doItem(m: ItemContent, o: Opcao, cat: Catalogos): Descricao | null {
  const arma = m.categoria === "arma", curta = m.descricao_curta?.trim();
  const fichas = ([["Dano", arma ? danoDaArma(m, o) : null], ["Alcance", o.alcance === "Adjacente" && arma ? null : o.alcance], ["Munição", m.municaoMax ? String(m.municaoMax) : null], ["Mãos", arma && m.maos ? String(m.maos) : null]] as [string, string | null][]).filter((f): f is [string, string] => !!f[1]);
  if (arma) {
    const propriedades = m.propertySlugs.flatMap((slug): BlocoDaDescricao[] => {
      const p = cat.properties?.find((x) => x.slug === slug), nome = slug === "rajada" && m.rajadaX ? `Rajada (${m.rajadaX})` : p?.nome;
      return p && nome ? [{ c: "li", b: nome, t: limpo(p.descricaoCurta ?? p.descricaoLonga ?? "").replace(/\bX\b/g, String(m.rajadaX ?? "X")) }] : [];
    });
    const habilidades = habilidadesDe(m);
    return curta || habilidades.length || propriedades.length ? { tipo: classeDaArma(m), fichas, blocos: [...(curta ? [{ c: "sb" as const, t: limpo(curta) }] : []), ...habilidades, ...propriedades] } : null;
  }
  const blocos = blocosDe(itemDescription(m, ["alcance", "custo", "municao"]));
  const abre = blocos[0];
  if (abre && !("cabeca" in abre) && abre.c === "pg" && blocos.length > 1) abre.c = "sb";
  return blocos.length ? { tipo: m.categoria_label ?? "Item", fichas, blocos } : null;
}

/** O texto de um item que não é ação: a peça de armadura no cartão de recursos. */
export function blocosDoItem(itemSlug: string, cat: Catalogos): BlocoDaDescricao[] {
  const m = cat.items.find((x) => x.slug === itemSlug);
  return m ? blocosDe(itemDescription(m, ["alcance", "custo", "municao"])) : [];
}

/** `null` = nada escrito sobre isto (o Desarmado, por exemplo). */
export function descricaoDe(o: Opcao, cat: Catalogos): Descricao | null {
  if (o.icone.magia) {
    const s = cat.spells.find((x) => x.slug === o.opcaoId);
    return s ? daMagia(s, o.magia?.naVertente ?? o.naVertente ?? 1) : null;
  }
  const m = o.itemSlug ? cat.items.find((x) => x.slug === o.itemSlug) : null;
  return m ? doItem(m, o, cat) : null;
}
