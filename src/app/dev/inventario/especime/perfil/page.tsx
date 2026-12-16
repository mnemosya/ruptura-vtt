import { assertDevRouteAllowed } from "@/lib/dev/guard";
import "@/features/perfil/perfil.css";
import "@/styles/app.css";
import "@/styles/areaV1.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
