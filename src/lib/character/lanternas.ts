/**
 * Que lanternas o personagem carrega. Rúnica (Utilidades) é item do Mercado;
 * a tática (Arsenal) é um módulo de arma sem item próprio, então vale também
 * o nome: um objeto entregue pelo narrador ou a arma que o menciona.
 *
 * O banco faz a mesma conta em `vtt_tem_lanterna`.
 */
export const LANTERNAS = ["runica", "tatica"] as const;
export type Lanterna = (typeof LANTERNAS)[number];
export type LanternasDoPersonagem = Record<Lanterna, boolean>;

const liso = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function lanternasDe(inventario: unknown): LanternasDoPersonagem {
  // "abrigo" ficou em casa: não está com o personagem.
  const itens = (Array.isArray(inventario) ? inventario : []).filter((i) => i && typeof i === "object" && i.estado !== "abrigo" && i.quantidade !== 0);
  const tem = (qual: Lanterna) => itens.some((i) => liso(i.itemSlug).includes(`lanterna_${qual}`) || liso(i.itemNome).includes(`lanterna ${qual}`));
  return { runica: tem("runica"), tatica: tem("tatica") };
}
