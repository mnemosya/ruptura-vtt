import { assertDevRouteAllowed } from "../../../../../lib/dev/guard";
import "../../../../_design/vtt-chassi.css";
import "../../../../_design/console.css";
import "../../../../mesas/[campaignId]/vtt/_painel/painel.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janelas-f.css";
import "../../../../mesas/[campaignId]/vtt/_tema/janela-dados.css";
import "../../../../ficha/_console/envioImagem.css";
import "../../../../ficha/_console/textoComRegras.css";
import "../../../../ficha/_console/panels/hud/hud-base.css";
import "../../../../ficha/_console/panels/hud/acoes.css";
import "../../../../ficha/_console/panels/hud/surto.css";
import "../../../../ficha/_console/panels/hud/ruptura.css";
import "../../../../ficha/_console/panels/hud/identidade.css";
import "../../../../ficha/_console/panels/hud/escalpos.css";
import "../../../../ficha/_console/panels/hud/catalogo-magias.css";
import "../../../../ficha/_console/panels/hud/equipamento-motion.css";
import "../../../../ficha/_console/panels/hud/janela-mercado.css";
import "../../../../ficha/_console/panels/hud/mercado-layout.css";
import "../../../../ficha/_console/panels/inventario/inventario-hud.css";
import "../../../../ficha/_console/panels/identidade/workspace.css";
import "../../../../ficha/_console/panels/classe/classe.css";
import "../../../../ficha/_console/panels/classe/classGame.css";
import "../../../../ficha/_console/panels/classe/classPolish.css";
import "../../../../ficha/_console/panels/classe/classModules.css";
import "../../../../ficha/_console/panels/classe/classSecondary.css";
import "../../../../ficha/_console/panels/classe/classOperations.css";
import "../../../../ficha/_console/panels/classe/ancoraRede.css";
import "../../../../ficha/_console/panels/classe/cacadorReticula.css";
import "../../../../ficha/_console/panels/classe/combatenteAnel.css";
import "../../../../ficha/_console/panels/classe/faceReserva.css";
import "../../../../ficha/_console/panels/classe/huntingCompanion.css";
import "../../../../ficha/_console/panels/classe/infiltradorBrechas.css";
import "../../../../ficha/_console/panels/classe/subclassCodex.css";
import "../../../../ficha/_console/panels/classe/tecnicoArtifice.css";
import "../../../../ficha/_console/panels/classe/tecnicoBiomecanico.css";
import "../../../../ficha/_console/panels/classe/tecnicoRoboticista.css";
import "../../../../ficha/_console/panels/classe/tecnicoUnidades.css";
import "../../../../ficha/_console/panels/classe/vanguardaNucleo.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
