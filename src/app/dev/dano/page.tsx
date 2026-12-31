import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { PreviewDano } from "./PreviewDano";
import "@/features/vtt/vtt.css";
import "@/features/vtt/combate/combate.css";

export const metadata = { title: "Dano na tela · Prévia Ruptura" };
export default function Page() {
  assertDevRouteAllowed();
  return <PreviewDano />;
}
