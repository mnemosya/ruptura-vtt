import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { oxanium } from "@/styles/oxanium";
import { Componentes } from "./Componentes";
import "@/styles/mesa.css";
import "@/styles/vtt-chassi.css";
import "@/styles/console.css";
import "@/features/vtt/vtt.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/tema/janelas-f.css";
import "@/features/vtt/painel/painel.css";
import "@/features/vtt/combate/combate.css";
import "@/features/vtt/painel/janelas/organizador/organizador.css";
import "@/features/vtt/painel/janelas/participantes/participantes.css";
import "@/features/ficha/console/panels/hud/hud-base.css";
import "@/features/ficha/console/panels/personagem/personagem.css";
import "@/features/ficha/console/retratoToken.css";
import "./componentes.css";

export const metadata = { title: "Componentes · Ruptura" };

export default function Page() {
  assertDevRouteAllowed();
  return <div className={oxanium.variable}><Componentes /></div>;
}
