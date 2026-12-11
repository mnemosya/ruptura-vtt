import { assertDevRouteAllowed } from "../../../../../lib/dev/guard";
import "../../../../_design/mesa.css";
import "../../../../mesas/[campaignId]/vtt/vtt.css";
import "../../../../_design/console.css";
import "../../../../mesas/[campaignId]/vtt/_tema/area-compacta.css";
import "../../../../mesas/[campaignId]/vtt/_tema/barras-contextuais.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janela-anotacoes-areas.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janela-combate.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janela-dados.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janela-mapa.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janela-medir-marcar.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janela-objetos-token.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janelas-f.css";
import "../../../../mesas/[campaignId]/vtt/_tema/tema-forja.css";
import "../../../../mesas/[campaignId]/vtt/_turnos/trilha-compacta.css";
import "../../../../mesas/[campaignId]/vtt/_painel/painel.css";
import "../../../../mesas/[campaignId]/vtt/_painel/bando.css";
import "../../../../mesas/[campaignId]/vtt/_painel/imagens.css";
import "../../../../mesas/[campaignId]/vtt/_painel/arquivo.css";
import "../../../../mesas/[campaignId]/vtt/_painel/trazer-personagem.css";
import "../../../../mesas/[campaignId]/vtt/_painel/janelas/organizador/organizador.css";
import "../../../../mesas/[campaignId]/vtt/_painel/janelas/organizador/editor/editor.css";
import "../../../../mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css";
import "../../../../mesas/[campaignId]/vtt/_handouts/handouts-mesa.css";
import "../../../../mesas/[campaignId]/vtt/_forja/forja.css";
import "../../../../mesas/[campaignId]/vtt/_forja/progressao/progressao.css";
import "../../../../mesas/[campaignId]/vtt/_compendio/compendio.css";
import "../../../../mesas/[campaignId]/vtt/_dados3d/seletor.css";
import "../../../../mesas/[campaignId]/vtt/_dados3d/rolador-e.css";
import "../../../../mesas/[campaignId]/vtt/_shell/tempo/tempo-board.css";
import "../../../../ficha/_console/panels/hud/hud-base.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
