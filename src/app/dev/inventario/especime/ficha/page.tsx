import { assertDevRouteAllowed } from "@/lib/dev/guard";
import "@/styles/vtt-chassi.css";
import "@/styles/console.css";
import "@/features/vtt/painel/painel.css";
import "@/features/vtt/tema/janelas-f.css";
import "@/features/vtt/tema/janela-dados.css";
import "@/features/ficha/console/envioImagem.css";
import "@/features/ficha/console/textoComRegras.css";
import "@/features/ficha/console/panels/hud/hud-base.css";
import "@/features/ficha/console/panels/hud/acoes.css";
import "@/features/ficha/console/panels/hud/surto.css";
import "@/features/ficha/console/panels/hud/ruptura.css";
import "@/features/ficha/console/panels/hud/identidade.css";
import "@/features/ficha/console/panels/hud/escalpos.css";
import "@/features/ficha/console/panels/hud/catalogo-magias.css";
import "@/features/ficha/console/panels/hud/equipamento-motion.css";
import "@/features/ficha/console/panels/hud/janela-mercado.css";
import "@/features/ficha/console/panels/hud/mercado-layout.css";
import "@/features/inventario/inventario-hud.css";
import "@/features/ficha/console/panels/identidade/workspace.css";
import "@/features/ficha/console/panels/classe/classe.css";
import "@/features/ficha/console/panels/classe/classGame.css";
import "@/features/ficha/console/panels/classe/classPolish.css";
import "@/features/ficha/console/panels/classe/classModules.css";
import "@/features/ficha/console/panels/classe/classSecondary.css";
import "@/features/ficha/console/panels/classe/classOperations.css";
import "@/features/ficha/console/panels/classe/ancoraRede.css";
import "@/features/ficha/console/panels/classe/cacadorReticula.css";
import "@/features/ficha/console/panels/classe/combatenteAnel.css";
import "@/features/ficha/console/panels/classe/faceReserva.css";
import "@/features/ficha/console/panels/classe/huntingCompanion.css";
import "@/features/ficha/console/panels/classe/infiltradorBrechas.css";
import "@/features/ficha/console/panels/classe/subclassCodex.css";
import "@/features/ficha/console/panels/classe/tecnicoArtifice.css";
import "@/features/ficha/console/panels/classe/tecnicoBiomecanico.css";
import "@/features/ficha/console/panels/classe/tecnicoRoboticista.css";
import "@/features/ficha/console/panels/classe/tecnicoUnidades.css";
import "@/features/ficha/console/panels/classe/vanguardaNucleo.css";
import { Especime } from "../Especime";

export const dynamic = "force-dynamic";

export default async function EspecimePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  assertDevRouteAllowed();
  const { id } = await searchParams;
  return <Especime id={id} />;
}
