import { assertDevRouteAllowed } from "@/lib/dev/guard";
import "@/styles/mesa.css";
import "@/features/vtt/vtt.css";
import "@/styles/console.css";
import "@/features/vtt/tema/area-compacta.css";
import "@/features/vtt/tema/barras-contextuais.css";
import "@/features/vtt/tema/janela-anotacoes-areas.css";
import "@/features/vtt/tema/janela-combate.css";
import "@/features/vtt/tema/janela-dados.css";
import "@/features/vtt/tema/janela-mapa.css";
import "@/features/vtt/tema/janela-medir-marcar.css";
import "@/features/vtt/tema/janela-objetos-token.css";
import "@/features/vtt/tema/janelas-f.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/turnos/trilha-compacta.css";
import "@/features/vtt/painel/painel.css";
import "@/features/vtt/painel/imagens.css";
import "@/features/vtt/painel/arquivo.css";
import "@/features/vtt/painel/trazer-personagem.css";
import "@/features/vtt/painel/janelas/organizador/organizador.css";
import "@/features/vtt/painel/janelas/organizador/editor/editor.css";
import "@/features/vtt/painel/janelas/organizador/handout/handout.css";
import "@/features/vtt/handouts/handouts-mesa.css";
import "@/features/forja/forja.css";
import "@/features/forja/progressao/progressao.css";
import "@/features/compendio/compendio.css";
import "@/features/vtt/dados3d/seletor.css";
import "@/features/vtt/dados3d/rolador-e.css";
import "@/features/vtt/shell/tempo/tempo-board.css";
import "@/features/ficha/console/panels/hud/hud-base.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
