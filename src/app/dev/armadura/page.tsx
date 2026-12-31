import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { PreviewArmadura } from "./PreviewArmadura";
import "@/features/vtt/vtt.css";
import "@/features/vtt/combate/combate.css";
import "./armadura.css";

export const metadata = { title: "Armadura no cartão · Prévia Ruptura" };
export default function Page() {
  assertDevRouteAllowed();
  return <PreviewArmadura />;
}
