/**
 * As leituras que a mesa faz ao ENTRAR e ao abrir uma ficha, servidas por
 * `/api/campaigns/[campaignId]/leituras`.
 *
 * Existem como rota porque o Next despacha as Server Actions do cliente
 * uma de cada vez: vinte leituras independentes viravam uma fila de mais
 * de dez segundos, e o primeiro clique esperava por ela. O acesso é
 * conferido dentro de cada leitura, como sempre foi.
 *
 * Só entra aqui o que apenas LÊ. Releitura logo depois de uma escrita
 * continua como action: a fila é o que garante que ela veja a escrita.
 */
import "server-only";
import { arquivoDoJogador } from "@/lib/campaign/arquivoActions";
import { getCampaign, listLogsForViewer } from "@/lib/table/storage";
import { handoutsDaMesa, meusHandouts, pinosDaCena } from "@/lib/campaign/handoutMesaActions";
import { assinarImagensAction, enderecosImagensAction, lerAvatarAssinadoAction, lerImagensCenaAction } from "@/lib/vtt/imageActions";
import { lerAnotacoesAction } from "../acoes/annotationActions";
import { lerMarcadoresAction } from "../acoes/marcadoresActions";
import { lerDesafiosAction } from "../acoes/desafioActions";
import { lerLanternasAction } from "../acoes/luzActions";
import { lerExploradoAction, lerParedesAction } from "../acoes/paredeActions";
import {
  lerCenaAction, lerPalcoAction, listarPersonagensAction, obterControleAction, obterUsuarioAtualAction,
} from "../acoes/sceneActions";
import { lerTempoCampanhaAction } from "../acoes/tempoActions";
import { lerTramasAction } from "../acoes/tramaActions";
import { lerContextoChatAction } from "../painel/acoes/chatPainel";
import { lerResumoPersonagemAction } from "../painel/acoes/personagensPainel";
import { lerRetratosFeedAction } from "../painel/acoes/retratosFeed";
import { lerTargetsAction } from "../painel/acoes/targetsPainel";
import { lerPontosAction } from "../acoes/pontoActions";
import { lerPulsoDaMesaAction } from "../painel/acoes/pulsoMesa";

export const LEITURAS = {
  usuario: () => obterUsuarioAtualAction(),
  controle: (campaignId: string) => obterControleAction(campaignId),
  personagens: (campaignId: string) => listarPersonagensAction(campaignId),
  tempo: (campaignId: string) => lerTempoCampanhaAction(campaignId),
  palco: (campaignId: string) => lerPalcoAction(campaignId),
  campanha: (campaignId: string) => getCampaign(campaignId),
  logs: (campaignId: string) => listLogsForViewer(campaignId, {}),
  marcadores: (campaignId: string) => lerMarcadoresAction(campaignId),
  chat: (campaignId: string) => lerContextoChatAction(campaignId),
  retratos: (campaignId: string, ids: string[]) => lerRetratosFeedAction(campaignId, ids),
  pulso: (campaignId: string, ids: string[]) => lerPulsoDaMesaAction(campaignId, ids),
  lanternas: (campaignId: string, ids: string[]) => lerLanternasAction(campaignId, ids),
  imagens: (campaignId: string, ids: string[]) => assinarImagensAction(campaignId, ids),
  /** Endereço que não vence — para quem guarda e desenha depois (chat). */
  imagensFixas: (campaignId: string, ids: string[]) => enderecosImagensAction(campaignId, ids),
  avatar: (campaignId: string, characterId: string) => lerAvatarAssinadoAction(campaignId, characterId),
  resumo: (campaignId: string, characterId: string) => lerResumoPersonagemAction(campaignId, characterId),
  arquivo: (campaignId: string) => arquivoDoJogador(campaignId),
  handoutsDaMesa: (campaignId: string) => handoutsDaMesa(campaignId),
  meusHandouts: (campaignId: string) => meusHandouts(campaignId),
  cena: (campaignId: string, sceneId: string) => lerCenaAction({ campaignId, sceneId }),
  imagensDaCena: (campaignId: string, sceneId: string) => lerImagensCenaAction(campaignId, sceneId),
  paredes: (campaignId: string, sceneId: string) => lerParedesAction({ campaignId, sceneId }),
  desafios: (campaignId: string, sceneId: string) => lerDesafiosAction({ campaignId, sceneId }),
  tramas: (campaignId: string, sceneId: string) => lerTramasAction({ campaignId, sceneId }),
  explorado: (campaignId: string, sceneId: string) => lerExploradoAction({ campaignId, sceneId }),
  anotacoes: (campaignId: string, sceneId: string) => lerAnotacoesAction({ campaignId, sceneId }),
  pinos: (campaignId: string, sceneId: string) => pinosDaCena(campaignId, sceneId),
  pontos: (campaignId: string, sceneId: string) => lerPontosAction({ campaignId, sceneId }),
  alvos: (_campaignId: string, sceneId: string) => lerTargetsAction(sceneId),
};

export type Leituras = typeof LEITURAS;
export type NomeLeitura = keyof Leituras;
