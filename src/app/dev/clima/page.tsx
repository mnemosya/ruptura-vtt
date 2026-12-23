import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { BancadaClima } from "./BancadaClima";
import "@/styles/mesa.css";
import "@/styles/vtt-chassi.css";
import "@/features/vtt/vtt.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/tema/janelas-f.css";
import "./clima.css";

export const metadata = { title: "Clima no mapa · Ruptura" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  assertDevRouteAllowed();
  return <BancadaClima inicial={await searchParams} />;
}
