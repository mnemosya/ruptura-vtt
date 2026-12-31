import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { ProvaDaFoto } from "./ProvaDaFoto";
import "@/styles/mesa.css";
import "@/styles/vtt-chassi.css";
import "@/features/vtt/vtt.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/shell/barra-compacta.css";
import "@/features/vtt/combate/combate.css";
import "../animacoes.css";

export const metadata = { title: "Foto do mapa · Ruptura" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  assertDevRouteAllowed();
  return <ProvaDaFoto inicial={await searchParams} />;
}
