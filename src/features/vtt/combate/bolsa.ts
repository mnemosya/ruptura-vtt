/**
 * O que está na mão, no Acesso Rápido e na Mochila durante o combate
 * (cap. 21, Sacar, guardar ou trocar e Recarregar; cap. 23, armas leves).
 * Regra pura: a tela mostra o custo e o servidor refaz a mesma conta.
 */

import type { Character } from "@/lib/character";
import { semArmaBase } from "@/lib/character/itemDisplayName";
import type { AmmoItemProfile } from "@/lib/character/ammunition";
import { consumeAttackAmmo, reloadMagazineWeapon } from "@/lib/character/ammunition";
import { occupiedEquipmentPositions } from "@/lib/character/equipmentPositions";
import { setItemEmEncaixe, setItemLoadoutState, type EncaixeEscolhido, type ItemContent } from "@/lib/character/inventory";
import { ehCelulaDeEnergia, fonteDoPadrao, listarFontesRecarga, recarregarDaFonte } from "@/lib/character/reloadSources";
import { AUTONOMIA_MAX, autonomiaDe } from "./familias";

/** As tabelas de armas leves do livro. O porte da ficha do item manda, quando existe. */
const LEVES = new Set([
  "armas_corpo_a_corpo_faca", "armas_de_arremesso_e_disparo_faca", "adaga", "fl_1_razor_adaga", "soco_ingles", "tonfa", "rv_4_shiv_faca", "facas_de_arremesso", "shuriken", "rv_12_razorstar_shuriken",
  "pistola_de_bolso", "revolver", "pistola_pesada", "sw_9_ghostline_pistola_pesada", "as_10_overdrive_pistola_pesada", "dl_8_cry_havoc_pistola_automatica", "pistola_voltaica", "ofuscador",
].map((s) => `armas_${s}`));
export const ehLeve = (m: Pick<ItemContent, "slug" | "classePorte"> | null | undefined): boolean => !!m && (m.classePorte ? m.classePorte === "leve" : LEVES.has(m.slug));

/** Do Acesso Rápido 1 PA; da Mochila 2. */
export const paDeSacar = (estado: string): 1 | 2 => (estado === "mochila" ? 2 : 1);
const NA_MAO = ["arma_primaria", "arma_secundaria"];
const vaiNaMao = (m: ItemContent | undefined) => m?.categoria === "arma" || m?.categoria === "escudo";

/** Arma e escudo ocupam a mão livre; sem ela, trocam com o que estava lá. O resto só fica marcado na trilha. */
export function sacarNaFicha(c: Character, id: string, itens: ReadonlyMap<string, ItemContent>): Character {
  const inst = c.inventario?.find((i) => i.id === id), m = inst && itens.get(inst.itemSlug), cat = itens as Map<string, ItemContent>;
  if (!inst || !m || !vaiNaMao(m)) return c;
  const naMao = (c.inventario ?? []).filter((i) => i.id !== id && i.estado === "empunhado"), ocupadas = naMao.flatMap((i) => occupiedEquipmentPositions(i, itens.get(i.itemSlug)));
  const encaixe: EncaixeEscolhido = m.categoria === "escudo" || (m.maos !== 2 && ocupadas.includes("arma_primaria") && !ocupadas.includes("arma_secundaria")) ? "arma_secundaria" : "arma_primaria";
  const novo = m.categoria === "escudo" ? setItemLoadoutState(c, id, "empunhado", cat) : setItemEmEncaixe(c, id, encaixe, cat);
  if (novo === c || inst.estado !== "acesso_rapido") return novo;
  // O que saiu da mão entra no lugar que ficou vago, se couber.
  const saiu = naMao.find((i) => novo.inventario?.some((x) => x.id === i.id && x.estado === "mochila"));
  return saiu ? setItemEmEncaixe(novo, saiu.id, inst.encaixeEscolhido ?? "acesso_rapido_1", cat) : novo;
}
/** Há mão livre para esta arma? */
export function trocaDeMao(c: Character, id: string, itens: ReadonlyMap<string, ItemContent>): boolean {
  const inst = c.inventario?.find((i) => i.id === id), m = inst && itens.get(inst.itemSlug);
  const ocupadas = (c.inventario ?? []).filter((i) => i.id !== id && i.estado === "empunhado").flatMap((i) => occupiedEquipmentPositions(i, itens.get(i.itemSlug)));
  return m?.categoria === "escudo" ? ocupadas.includes("arma_secundaria") : m?.maos === 2 ? NA_MAO.some((x) => ocupadas.includes(x)) : NA_MAO.every((x) => ocupadas.includes(x));
}

export const perfisDeMunicao = (itens: Iterable<ItemContent>): AmmoItemProfile[] =>
  [...itens].filter((i) => i.categoria === "municao").map((i) => ({ slug: i.slug, nome: i.nome, familia: i.ammoFamilia, armasCompativeis: i.ammoArmasCompativeis, kitQuantidade: null }));

// ── Munição que se reveste ──────────────────────────────────────────

/** A munição carregada não é um item: responde pela arma. A da aljava, pela aljava e pelo tipo. */
export const municaoCarregada = (armaId: string) => `${armaId}:municao`;
export interface Municao { id: string; nome: string; onde: string; quantidade: number; /** De que arma ou suporte. */ doItem: string }
export const municoesDe = (c: Pick<Character, "inventario">): Municao[] => (c.inventario ?? []).flatMap((i): Municao[] => [
  ...((i.municaoAtual ?? 0) > 0 ? [{ id: municaoCarregada(i.id), nome: `Munição de ${semArmaBase(i.itemNome)}`, onde: "Carregada", quantidade: i.municaoAtual!, doItem: i.id }] : []),
  ...(i.estado === "equipado" ? i.aljava?.stacks ?? [] : []).filter((s) => s.quantidade > 0).map((s) => ({ id: `${i.id}:${s.contentSlug}`, nome: s.nome, onde: i.itemNome, quantidade: s.quantidade, doItem: i.id })),
]);
/** A munição que sai no próximo disparo desta arma. */
export function municaoDoTiro(c: Character, m: ItemContent, armaId: string): string | null {
  const g = consumeAttackAmmo(c, [m], { weaponInstanceId: armaId });
  return !g.consumedFromInstanceId ? null : g.consumedFromInstanceId === armaId ? municaoCarregada(armaId) : `${g.consumedFromInstanceId}:${g.consumedFlechaSlug}`;
}

const nomeDoSuporte = (i: NonNullable<Character["inventario"]>[number]) => (i.aljava?.tipo === "cartucheira" ? "cartucheira" : "aljava");
/** Por que esta arma, que não está cheia, não tem com o que recarregar. */
export function motivoSemRecarga(c: Character, armaId: string, m: ItemContent, perfis: AmmoItemProfile[]): string {
  if (autonomiaDe(m && { itemSlug: m.slug }) !== null) return "Sem Bateria Rúnica no inventário";
  // A munição de um suporte só vale com ele equipado: conta o que haveria se os que estão com a pessoa estivessem.
  const guardado = (i: NonNullable<Character["inventario"]>[number]) => !!i.aljava && (i.estado === "mochila" || i.estado === "acesso_rapido");
  const f = listarFontesRecarga({ ...c, inventario: c.inventario?.map((i) => (guardado(i) ? { ...i, estado: "equipado" as const } : i)) }, armaId, m, perfis).find((x) => x.local === "suporte");
  const suporte = f && c.inventario!.find((i) => i.id === f.instanceId);
  return !suporte ? "Sem munição no inventário" : nomeDoSuporte(suporte) === "cartucheira" ? "Cartucheira não equipada" : "Aljava não equipada";
}

const BATERIA = "ferramentas_e_utilidades_bateria_runica", CARGAS_DA_BATERIA = 3;
/** Uma carga de Bateria Rúnica devolve toda a autonomia da Motosserra. */
function recarregarMotor(c: Character, armaId: string): ReturnType<typeof recarregar> {
  const lugar = (i: { estado: string }) => ["empunhado", "acesso_rapido", "equipado", "mochila"].indexOf(i.estado);
  const b = (c.inventario ?? []).filter((i) => i.itemSlug === BATERIA && lugar(i) >= 0 && (i.quantidade ?? 1) > 0 && (i.cargasAtual ?? CARGAS_DA_BATERIA) > 0).sort((x, y) => lugar(x) - lugar(y))[0];
  if (!b) return null;
  const resta = (b.cargasAtual ?? CARGAS_DA_BATERIA) - 1, quantas = b.quantidade ?? 1, longe = b.estado === "mochila";
  const inventario = c.inventario!.flatMap((i) => (i.id === armaId ? [{ ...i, municaoAtual: AUTONOMIA_MAX }] : i.id !== b.id ? [i] : resta > 0 ? [{ ...i, cargasAtual: resta }] : quantas > 1 ? [{ ...i, quantidade: quantas - 1, cargasAtual: CARGAS_DA_BATERIA }] : []));
  return { pa: longe ? 2 : 1, ficha: { ...c, inventario }, origem: longe ? "da mochila" : "do Acesso Rápido", de: b.id, trocou: false };
}

/** Recarregar esta arma agora: da fonte padrão dela ou da mais barata. `null`: cheia ou sem munição. */
export function recarregar(c: Character, armaId: string, m: ItemContent, perfis: AmmoItemProfile[]): { pa: 1 | 2; ficha: Character; /** O lugar, para ler depois de "Recarregar". */ origem: string; /** De onde a munição saiu. */ de: string | null; /** Nada do que estava na arma ficou. */ trocou: boolean } | null {
  const inst = c.inventario?.find((i) => i.id === armaId);
  const motor = autonomiaDe(inst);
  if (motor !== null) return motor >= AUTONOMIA_MAX ? null : recarregarMotor(c, armaId);
  if (!inst || !m.municaoMax || (inst.municaoAtual ?? 0) >= m.municaoMax) return null;
  const fontes = ehCelulaDeEnergia(m) ? [] : listarFontesRecarga(c, armaId, m, perfis), fonte = fonteDoPadrao(fontes, inst.fonteRecargaPadrao) ?? fontes[0];
  const r = ehCelulaDeEnergia(m) ? reloadMagazineWeapon(c, armaId, m, perfis) : fonte ? recarregarDaFonte(c, armaId, m, fonte) : null;
  // A célula de energia não vem com a fonte: o custo diz de onde ela saiu.
  const local = fonte?.local ?? (r?.custoPa === 2 ? "mochila" : "acesso_rapido"), suporte = local === "suporte" && c.inventario?.find((i) => i.id === fonte!.instanceId);
  return r && !r.motivoFalha ? { pa: r.custoPa ?? 1, ficha: r.character, origem: suporte ? `da ${nomeDoSuporte(suporte)}` : local === "mochila" ? "da mochila" : "do Acesso Rápido", de: !fonte ? null : fonte.local === "suporte" ? `${fonte.instanceId}:${fonte.contentSlug}` : fonte.instanceId, trocou: !fonte || !inst.municaoAtual } : null;
}
