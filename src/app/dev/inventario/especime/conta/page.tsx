import { assertDevRouteAllowed } from "@/lib/dev/guard";
import "@/app/_design/app.css";
import "@/app/_design/areaGlobal.css";
import "@/app/_design/areaV1.css";
import "@/app/_design/console.css";
import "@/app/_design/marca.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
