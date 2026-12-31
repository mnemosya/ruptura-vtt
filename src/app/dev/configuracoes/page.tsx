import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { oxanium } from "@/styles/oxanium";
import { PreviaConfiguracoes } from "./PreviaConfiguracoes";
import "@/features/vtt/painel/janelas/organizador/organizador.css";
import "@/features/vtt/painel/janelas/participantes/participantes.css";
import "./configuracoes.css";

export const metadata = { title: "Configurações da mesa · Prévia Ruptura" };

export default function Page() {
  assertDevRouteAllowed();
  return <div className={oxanium.variable}><PreviaConfiguracoes /></div>;
}
