import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { oxanium } from "@/styles/oxanium";
import { BotoesPadrao } from "./BotoesPadrao";
import "./botoes.css";

export const metadata = { title: "Botões · Prévia Ruptura" };

export default function Page() {
  assertDevRouteAllowed();
  return <div className={oxanium.variable}><BotoesPadrao /></div>;
}
