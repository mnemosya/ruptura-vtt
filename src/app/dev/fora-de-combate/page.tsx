import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { PreviewForaDeCombate } from "./PreviewForaDeCombate";
import "@/features/vtt/vtt.css";
import "@/features/vtt/combate/combate.css";
import "./fora-de-combate.css";

export const metadata = { title: "Fora de combate no mapa · Prévia Ruptura" };
export default function Page() {
  assertDevRouteAllowed();
  return <PreviewForaDeCombate />;
}
