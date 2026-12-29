import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { linhaParaTokenVtt } from "@/lib/vtt/sceneStorage";
import { distanciaEntrePegadas, pegadaEfetiva, projetarPegada } from "@/features/vtt/dominio/pegada";
import { metrosEntre } from "@/features/vtt/combate/area";
import type { PontoAxial } from "@/features/vtt/dominio/escalaMapa";
import { corpoDoToken, distanciaEntreCorpos, usaGradeNasCamadas } from "@/features/vtt/dominio/semGrade";
export async function distanciaTokens(sceneId:string, actorId:string,targetId:string):Promise<number|null> {
  const client=await getScopedTableClient();
  const {data,error}=await client.rpc("read_vtt_scene_tokens",{p_scene_id:sceneId});
  if(error || !Array.isArray(data)) return null;
  const tokens=data.map(t=>linhaParaTokenVtt(t as Record<string,unknown>));
  const a=tokens.find(t=>t.id===actorId), b=tokens.find(t=>t.id===targetId);
  if(!a||!b)return null;
  const {data:cena}=await client.from("vtt_scenes").select("camadas").eq("id",sceneId).maybeSingle();
  if(!usaGradeNasCamadas(cena?.camadas as Parameters<typeof usaGradeNasCamadas>[0])) {
    const corpo=(t:typeof a)=>corpoDoToken({q:t.q+(t.offsetQ??0),r:t.r+(t.offsetR??0)},pegadaEfetiva({categoria:t.tamanho,orientacao:t.orientacao,pegadaPersonalizada:t.pegadaPersonalizada}));
    return distanciaEntreCorpos(corpo(a),corpo(b));
  }
  const positions=(t:typeof a)=>projetarPegada(t,pegadaEfetiva({categoria:t.tamanho,orientacao:t.orientacao,pegadaPersonalizada:t.pegadaPersonalizada}));
  return distanciaEntrePegadas(positions(a),positions(b));
}

/** Do centro do token a um ponto do mapa. */
export async function distanciaAoPonto(sceneId: string, tokenId: string, ponto: PontoAxial): Promise<number | null> {
  const client = await getScopedTableClient(), { data } = await client.rpc("read_vtt_scene_tokens", { p_scene_id: sceneId });
  const linha = Array.isArray(data) ? (data as Record<string, unknown>[]).find((t) => t.id === tokenId) : null, t = linha && linhaParaTokenVtt(linha);
  return t ? metrosEntre(corpoDoToken({ q: t.q + (t.offsetQ ?? 0), r: t.r + (t.offsetR ?? 0) }, pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada })).centro, ponto) : null;
}
