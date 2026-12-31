import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { oxanium } from "@/styles/oxanium";
import { PropostaDeAvisos } from "./PropostaDeAvisos";
import "@/features/vtt/combate/combate.css";
import "./design.css";

export const metadata = { title: "Avisos da mesa · Proposta Ruptura" };

export default function Page() {
  assertDevRouteAllowed();
  return <div className={oxanium.variable}><PropostaDeAvisos /></div>;
}
