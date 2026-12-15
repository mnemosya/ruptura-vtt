import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { PreviewAcoes } from "./PreviewAcoes";
import "@/styles/console.css";

export const metadata = { title: "Ações · Prévia Ruptura" };
export default function Page() {
  assertDevRouteAllowed();
  return <PreviewAcoes />;
}
