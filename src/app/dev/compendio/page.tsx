/**
 * `/dev/compendio` — vitrine de todos os componentes do Compêndio.
 * `?peca=celular` mostra só o que aparece abaixo de 768px (usado no iframe).
 */
import { assertDevRouteAllowed } from "../../../lib/dev/guard";
import { GaleriaCompendio } from "./GaleriaCompendio";

export const dynamic = "force-dynamic";

export const metadata = { title: "Compêndio · componentes" };

export default async function DevCompendioPage({ searchParams }: { searchParams: Promise<{ peca?: string }> }) {
  assertDevRouteAllowed();
  const { peca } = await searchParams;
  return <GaleriaCompendio soCelular={peca === "celular"} />;
}
