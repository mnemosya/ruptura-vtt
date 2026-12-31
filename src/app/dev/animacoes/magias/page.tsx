import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { BancadaMagias } from "./BancadaMagias";
import "@/styles/mesa.css";
import "@/styles/vtt-chassi.css";
import "@/features/vtt/vtt.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/shell/barra-compacta.css";
import "@/features/vtt/combate/combate.css";
import "@/features/vtt/combate/animacao/animacao.css";
import "../animacoes.css";

export const metadata = { title: "Magias de combate · Ruptura" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  assertDevRouteAllowed();
  return <BancadaMagias inicial={await searchParams} />;
}
