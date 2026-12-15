import { assertDevRouteAllowed } from "@/lib/dev/guard";
import "@/app/_design/mesa.css";
import "@/app/mesas/[campaignId]/vtt/vtt.css";
import "@/app/_design/console.css";
import "@/app/mesas/[campaignId]/vtt/_tema/area-compacta.css";
import "@/app/mesas/[campaignId]/vtt/_tema/barras-contextuais.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janela-anotacoes-areas.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janela-combate.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janela-dados.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janela-mapa.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janela-medir-marcar.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janela-objetos-token.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janelas-f.css";
import "@/app/mesas/[campaignId]/vtt/_tema/tema-forja.css";
import "@/app/mesas/[campaignId]/vtt/_turnos/trilha-compacta.css";
import "@/app/mesas/[campaignId]/vtt/_painel/painel.css";
import "@/app/mesas/[campaignId]/vtt/_painel/imagens.css";
import "@/app/mesas/[campaignId]/vtt/_painel/arquivo.css";
import "@/app/mesas/[campaignId]/vtt/_painel/trazer-personagem.css";
import "@/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/organizador.css";
import "@/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/editor/editor.css";
import "@/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css";
import "@/app/mesas/[campaignId]/vtt/_handouts/handouts-mesa.css";
import "@/app/mesas/[campaignId]/vtt/_forja/forja.css";
import "@/app/mesas/[campaignId]/vtt/_forja/progressao/progressao.css";
import "@/app/mesas/[campaignId]/vtt/_compendio/compendio.css";
import "@/app/mesas/[campaignId]/vtt/_dados3d/seletor.css";
import "@/app/mesas/[campaignId]/vtt/_dados3d/rolador-e.css";
import "@/app/mesas/[campaignId]/vtt/_shell/tempo/tempo-board.css";
import "@/app/ficha/_console/panels/hud/hud-base.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
