import { assertDevRouteAllowed } from "../../../lib/dev/guard";
import { CompendioModal } from "../../mesas/(global)/compendio/CompendioModal";

export const dynamic = "force-dynamic";

export default function CompendioAntigoPage() {
  assertDevRouteAllowed();
  return <CompendioModal versao="1.2" />;
}
