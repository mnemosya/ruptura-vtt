import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { FolhasMontar } from "./FolhasMontar";
import "@/styles/mesa.css";
import "@/styles/vtt-chassi.css";
import "@/features/vtt/vtt.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/tema/janelas-f.css";
import "@/features/vtt/tema/gaveta-montar.css";
import "./montar.css";

export const metadata = { title: "Gaveta do Montar · componentes · Ruptura" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ folha?: string }> }) {
  assertDevRouteAllowed();
  const { folha } = await searchParams;
  return <FolhasMontar folha={folha} />;
}
