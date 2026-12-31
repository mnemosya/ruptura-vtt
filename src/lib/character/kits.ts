/**
 * Armas vendidas em kit: um item só no inventário, várias peças na mão.
 * Com duas ou mais peças, a mesma arma ocupa a mão primária e a secundária.
 */
const DO_KIT: Readonly<Record<string, number>> = { armas_facas_de_arremesso: 4, armas_shuriken: 6, armas_rv_4_shiv_faca: 2, armas_rv_12_razorstar_shuriken: 3 };

interface Arma { itemSlug: string; quantidade: number }
export const pecasDaArma = (i: Arma): number => Math.max(1, i.quantidade) * (DO_KIT[i.itemSlug] ?? 1);
/** Uma peça em cada mão. */
export const nasDuasMaos = (i: Arma & { estado: string; segundaMao?: boolean }): boolean => !!i.segundaMao && i.estado === "empunhado" && pecasDaArma(i) >= 2;
