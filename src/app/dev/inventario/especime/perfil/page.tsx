import { assertDevRouteAllowed } from "../../../../../lib/dev/guard";
import "../../../../perfil/perfil.css";
import "../../../../_design/app.css";
import "../../../../_design/areaV1.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
