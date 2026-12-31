/**
 * A carga que ABRE uma cena: o estado dela mais o que o mapa precisa
 * para o primeiro quadro — visão, paredes, área explorada e imagens.
 *
 * Vem tudo numa ação só porque o Next despacha as Server Actions do
 * cliente uma de cada vez: lidas em separado, as paredes esperavam chat,
 * retratos e calendário, e o jogador ficava no escuro até lá.
 *
 * Falha num complemento não derruba a cena: ele vai `null` e o hook
 * correspondente lê por conta própria, como faz nas releituras.
 */
import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { getCurrentUser } from "@/lib/auth/session";
import { type ImagemCena, imagensCenaDeJson } from "@/lib/vtt/imagemCena";
import { assinarDownloadUrls } from "@/lib/vtt/imageService";
import { carregarCena, type EstadoCena, idDaCenaDoUsuario } from "@/lib/vtt/sceneStorage";
import { aberturaDeLinha, type AberturaParede, type ParedeCena, paredeDeLinha } from "../dominio/paredes";
import { seguirSem } from "@/lib/logger";

export const COLUNAS_PAREDE = "id, scene_id, tipo, pontos, bloqueia_movimento, revision";
export const COLUNAS_ABERTURA = "id, wall_id, scene_id, tipo, segmento, t, largura_m, estado, revision";
const PAGINA_EXPLORADO = 1000;
const MAX_EXPLORADO = 200_000;

export interface ParedesLidas {
  paredes: ParedeCena[];
  aberturas: AberturaParede[];
  visaoLigada: boolean;
  paredesVisiveis: boolean;
}

export interface ImagensIniciais {
  imagens: ImagemCena[];
  /** Arquivos para os quais se pediu URL: imagens da cena e retratos dos tokens. */
  idsPedidos: string[];
  /** Só os que esta pessoa pode ver. */
  urls: Record<string, string>;
}

export interface CargaInicial {
  paredes: ParedesLidas | null;
  explorado: [number, number][] | null;
  imagens: ImagensIniciais | null;
}

export type CenaAberta = EstadoCena & { inicial: CargaInicial };

export async function lerParedesDaCena(campaignId: string, sceneId: string): Promise<ParedesLidas> {
  const client = await getScopedTableClient();
  const [w, a, c] = await Promise.all([
    client.from("vtt_walls").select(COLUNAS_PAREDE)
      .eq("campaign_id", campaignId).eq("scene_id", sceneId).order("created_at"),
    client.from("vtt_wall_openings").select(COLUNAS_ABERTURA)
      .eq("campaign_id", campaignId).eq("scene_id", sceneId).order("created_at"),
    client.from("vtt_scenes").select("visao_ligada, paredes_visiveis")
      .eq("campaign_id", campaignId).eq("id", sceneId).maybeSingle(),
  ]);
  const erro = w.error ?? a.error ?? c.error;
  if (erro) throw new Error(erro.message);
  return {
    paredes: (w.data ?? []).map((r) => paredeDeLinha(r)).filter((p): p is ParedeCena => p !== null),
    aberturas: (a.data ?? []).map((r) => aberturaDeLinha(r)).filter((p): p is AberturaParede => p !== null),
    visaoLigada: c.data?.visao_ligada === true,
    paredesVisiveis: c.data?.paredes_visiveis !== false,
  };
}

/** A primeira página diz o total; as outras vão juntas. */
export async function lerExploradoDaCena(campaignId: string, sceneId: string): Promise<[number, number][]> {
  const client = await getScopedTableClient();
  const pagina = async (de: number) => {
    const { data, error, count } = await client.from("vtt_scene_explored")
      .select("q, r", de === 0 ? { count: "exact" } : undefined)
      .eq("campaign_id", campaignId).eq("scene_id", sceneId)
      .order("r").order("q").range(de, de + PAGINA_EXPLORADO - 1);
    if (error) throw new Error(error.message);
    return { celulas: (data ?? []).map((l): [number, number] => [l.q as number, l.r as number]), total: count ?? 0 };
  };
  const primeira = await pagina(0);
  const inicios: number[] = [];
  for (let de = PAGINA_EXPLORADO; de < Math.min(primeira.total, MAX_EXPLORADO); de += PAGINA_EXPLORADO) inicios.push(de);
  const resto = await Promise.all(inicios.map(pagina));
  return [primeira, ...resto].flatMap((p) => p.celulas);
}

async function lerImagens(sceneId: string): Promise<ImagemCena[]> {
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("read_vtt_scene_images", { p_scene_id: sceneId });
  if (error) throw new Error(error.message);
  return imagensCenaDeJson(data);
}

async function assinarIniciais(imagens: ImagemCena[], estado: EstadoCena): Promise<ImagensIniciais | null> {
  const usuario = await getCurrentUser();
  if (!usuario) return null;
  const idsPedidos = Array.from(new Set([
    ...imagens.map((i) => i.imageId),
    ...estado.tokens.map((t) => t.retratoEfetivoId).filter((id): id is string => !!id),
  ]));
  return { imagens, idsPedidos, urls: Object.fromEntries(await assinarDownloadUrls(idsPedidos, usuario.id)) };
}

/** `null` quando a cena não existe ou não é de quem pede (ver `carregarCena`). */
export async function abrirCena(campaignId: string, sceneId: string): Promise<CenaAberta | null> {
  const [estado, paredes, explorado, imagens] = await Promise.all([
    carregarCena(sceneId),
    lerParedesDaCena(campaignId, sceneId).catch(seguirSem("cargaCena.lerParedesDaCena", null)),
    lerExploradoDaCena(campaignId, sceneId).catch(seguirSem("cargaCena.lerExploradoDaCena", null)),
    lerImagens(sceneId).catch(seguirSem("cargaCena.lerImagens", null)),
  ]);
  if (!estado) return null;
  const iniciais = imagens ? await assinarIniciais(imagens, estado).catch(seguirSem("cargaCena.assinarIniciais", null)) : null;
  return { ...estado, inicial: { paredes, explorado, imagens: iniciais } };
}

/** A cena em que esta pessoa está. */
export async function abrirMinhaCena(campaignId: string): Promise<CenaAberta | null> {
  const sceneId = await idDaCenaDoUsuario(campaignId);
  return sceneId ? abrirCena(campaignId, sceneId) : null;
}
