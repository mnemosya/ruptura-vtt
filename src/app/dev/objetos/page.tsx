import { assertDevRouteAllowed } from "../../../lib/dev/guard";
import { EstudoObjetos } from "./EstudoObjetos";
import "./objetos.css";

export const metadata = { title: "Objetos no mapa · Ruptura" };

export default function Page() {
  assertDevRouteAllowed();
  return <EstudoObjetos />;
}
