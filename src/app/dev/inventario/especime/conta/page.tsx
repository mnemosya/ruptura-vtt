import { assertDevRouteAllowed } from "@/lib/dev/guard";
import "@/styles/app.css";
import "@/styles/areaGlobal.css";
import "@/styles/areaV1.css";
import "@/styles/console.css";
import "@/styles/marca.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
