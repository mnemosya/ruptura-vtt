import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { PreviewEtiquetas } from "./PreviewEtiquetas";
import "@/features/vtt/vtt.css";
import "@/features/vtt/combate/combate.css";
import "./etiquetas.css";

export const metadata = { title: "Etiqueta de condição · Prévia Ruptura" };
export default function Page() {
  assertDevRouteAllowed();
  return <PreviewEtiquetas />;
}
