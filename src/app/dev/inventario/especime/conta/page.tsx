import { assertDevRouteAllowed } from "../../../../../lib/dev/guard";
import "../../../../_design/app.css";
import "../../../../_design/areaGlobal.css";
import "../../../../_design/areaV1.css";
import "../../../../_design/console.css";
import "../../../../_design/marca.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
