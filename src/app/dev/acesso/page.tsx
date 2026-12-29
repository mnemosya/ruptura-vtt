import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { FolhasAcesso } from "./FolhasAcesso";
import "@/styles/mesa.css";
import "@/styles/vtt-chassi.css";
import "@/features/vtt/vtt.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/tema/janelas-f.css";
import "@/features/ficha/console/panels/hud/hud-base.css";
import "@/features/vtt/combate/combate.css";
import "@/features/vtt/tema/desafio-acesso.css";

export const metadata = { title: "Desafio de Acesso · componentes · Ruptura" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ tela?: string; caso?: string }> }) {
  assertDevRouteAllowed();
  const { tela, caso } = await searchParams;
  return <FolhasAcesso tela={tela ?? "jogador"} caso={Number(caso) || 0} />;
}
