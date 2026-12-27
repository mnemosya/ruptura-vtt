import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { BancadaAnimacoes } from "./BancadaAnimacoes";
import "@/styles/mesa.css";
import "@/styles/vtt-chassi.css";
import "@/features/vtt/vtt.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/shell/barra-compacta.css";
import "@/features/vtt/tema/janelas-f.css";
import "@/features/vtt/combate/combate.css";
import "@/features/vtt/combate/animacao/animacao.css";
import "./animacoes.css";

export const metadata = { title: "Animações de combate · Ruptura" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  assertDevRouteAllowed();
  return <BancadaAnimacoes inicial={await searchParams} />;
}
