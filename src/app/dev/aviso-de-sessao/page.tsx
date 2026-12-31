import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { PreviewAvisoDeSessao } from "./PreviewAvisoDeSessao";
import "./aviso-de-sessao.css";

export const metadata = { title: "Aviso de sessão · Prévia Ruptura" };
export default function Page() {
  assertDevRouteAllowed();
  return <PreviewAvisoDeSessao />;
}
