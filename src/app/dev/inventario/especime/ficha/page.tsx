import { assertDevRouteAllowed } from "@/lib/dev/guard";
import "@/app/_design/vtt-chassi.css";
import "@/app/_design/console.css";
import "@/app/mesas/[campaignId]/vtt/_painel/painel.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janelas-f.css";
import "@/app/mesas/[campaignId]/vtt/_tema/janela-dados.css";
import "@/app/ficha/_console/envioImagem.css";
import "@/app/ficha/_console/textoComRegras.css";
import "@/app/ficha/_console/panels/hud/hud-base.css";
import "@/app/ficha/_console/panels/hud/acoes.css";
import "@/app/ficha/_console/panels/hud/surto.css";
import "@/app/ficha/_console/panels/hud/ruptura.css";
import "@/app/ficha/_console/panels/hud/identidade.css";
import "@/app/ficha/_console/panels/hud/escalpos.css";
import "@/app/ficha/_console/panels/hud/catalogo-magias.css";
import "@/app/ficha/_console/panels/hud/equipamento-motion.css";
import "@/app/ficha/_console/panels/hud/janela-mercado.css";
import "@/app/ficha/_console/panels/hud/mercado-layout.css";
import "@/app/ficha/_console/panels/inventario/inventario-hud.css";
import "@/app/ficha/_console/panels/identidade/workspace.css";
import "@/app/ficha/_console/panels/classe/classe.css";
import "@/app/ficha/_console/panels/classe/classGame.css";
import "@/app/ficha/_console/panels/classe/classPolish.css";
import "@/app/ficha/_console/panels/classe/classModules.css";
import "@/app/ficha/_console/panels/classe/classSecondary.css";
import "@/app/ficha/_console/panels/classe/classOperations.css";
import "@/app/ficha/_console/panels/classe/ancoraRede.css";
import "@/app/ficha/_console/panels/classe/cacadorReticula.css";
import "@/app/ficha/_console/panels/classe/combatenteAnel.css";
import "@/app/ficha/_console/panels/classe/faceReserva.css";
import "@/app/ficha/_console/panels/classe/huntingCompanion.css";
import "@/app/ficha/_console/panels/classe/infiltradorBrechas.css";
import "@/app/ficha/_console/panels/classe/subclassCodex.css";
import "@/app/ficha/_console/panels/classe/tecnicoArtifice.css";
import "@/app/ficha/_console/panels/classe/tecnicoBiomecanico.css";
import "@/app/ficha/_console/panels/classe/tecnicoRoboticista.css";
import "@/app/ficha/_console/panels/classe/tecnicoUnidades.css";
import "@/app/ficha/_console/panels/classe/vanguardaNucleo.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
