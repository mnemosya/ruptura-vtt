import "server-only";

/**
 * O que um disparo faz além do dano: quem está em volta testa, a flecha
 * prende ou envenena, o chão congela ou pega fogo. Volta com o Desfazer do
 * golpe (`voltarDoTiro`), que encontra tudo pelo `workflowId`.
 */

import { addLog } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import { TAMANHOS } from "@/lib/vtt/hex";
import { linhaParaTokenVtt } from "@/lib/vtt/sceneStorage";
import { RT } from "../combate/animacao/motor";
import { deMetros, emMetros } from "../combate/area";
import { ARPAO, FIXACAO, FLECHA_TOXICA, doTiroDe, flechaDe, type Rastro } from "../combate/arsenalNoMapa";
import type { Conjuracao } from "../combate/conjuracao";
import { efeitoNovo, lugarDeJson, type Efeito } from "../combate/efeitos";
import { cdDe, magiaDoCombate } from "../combate/magias";
import { idDaPeca, ondeFicaCaida } from "../combate/arremessadas";
import { aplicarComando } from "../combate/modelo";
import type { Lutador } from "../combate/troca";
import { gravarNaCena, tokensDaCena, trilhaOuLivre } from "./combateServidor";
import { condicao, trazerDaFicha } from "./corpoServidor";
import { lutadorDe } from "./trocaServidor";

type P = Record<string, unknown>;
const txt = (p: P, k: string): string | null => (typeof p[k] === "string" && p[k] ? p[k] as string : null);
/** O que a tela mandou com o disparo, já conferido. */
export interface GuardadoDoTiro { arma: string | null; flecha: string | null; lugar: ReturnType<typeof lugarDeJson>; perto: string[]; parede: { q: number; r: number } | null; /** A arma arremessada, que fica onde cair. */ peca?: { id: string; nome: string } }

export function rastroDeJson(v: Rastro | null | undefined, arma: string | null, flecha: string | null): GuardadoDoTiro | null {
  if (!v || !Object.keys(doTiroDe(arma, flechaDe(flecha))).length) return null;
  const perto = Array.isArray(v.perto) ? [...new Set(v.perto.filter((x) => typeof x === "string"))].slice(0, 40) : [], w = v.parede;
  return { arma, flecha, lugar: lugarDeJson(v.lugar), perto, parede: w && Number.isFinite(w.q) && Number.isFinite(w.r) ? { q: w.q, r: w.r } : null };
}

/** `dano`: o que entrou no alvo; `null` = o golpe não o atingiu. Chamar de novo não repete nada. */
export async function depoisDoTiro(campaignId: string, p: P, dano: number | null, visibility: TableLogEntry["visibility"]): Promise<void> {
  const tiro = p.doTiro as GuardadoDoTiro | null | undefined, sceneId = txt(p, "sceneId"), wf = txt(p, "workflowId"), de = txt(p, "actorTokenId"), para = (p.alvoOriginal as Lutador | undefined)?.tokenId;
  if (!tiro || !sceneId || !wf || !de || !para) return;
  try {
    const faz = doTiroDe(tiro.arma, flechaDe(tiro.flecha)), acertou = dano !== null, noCorpo = acertou && p.bloqueou !== true && !p.naCobertura;
    const [tokens, trilha] = await Promise.all([tokensDaCena(sceneId), trilhaOuLivre(sceneId, [de, para])]), eu = tokens.find((t) => t.id === de), alvo = tokens.find((t) => t.id === para);
    if (!eu || !alvo) return;
    if (tiro.peca) {
      const [a, b] = [eu, alvo].map((t) => linhaParaTokenVtt(t as unknown as Record<string, unknown>)), centro = (t: typeof a) => emMetros({ q: t.q + (t.offsetQ ?? 0), r: t.r + (t.offsetR ?? 0) }), { id, nome } = tiro.peca;
      await gravarNaCena(sceneId, [de, para], (e) => Array.from({ length: Math.max(1, Math.trunc(Number(p.disparos) || 1)) }, (_, i) => i).reduce((x, i) => aplicarComando(x, { t: "soltar", id: de,
        item: { id: idDaPeca(id, wf, i), nome, em: para, de: deMetros(centro(a)), para: deMetros(ondeFicaCaida(centro(a), centro(b), RT * TAMANHOS[b.tamanho].escala, acertou, i)) } }), e));
      return;
    }
    const novos: Efeito[] = [];
    if (faz.fica && tiro.lugar) novos.push(efeitoNovo({ id: `${wf}:chao`, magia: faz.fica, de, vertente: 0, lugar: tiro.lugar, ateAbrir: de, ate: { rodada: trilha.rodada + 1, janela: "lentos" } }));
    if (faz.flecha === "arpao" && noCorpo) novos.push(efeitoNovo({ id: `${wf}:arpao`, magia: ARPAO, de, em: para, vertente: 0, texto: "até soltar" }));
    let prendeu = false;
    if (faz.flecha === "fixacao" && noCorpo && dano > 0 && tiro.parede && !trilha.efeitos.some((e) => e.id === `${wf}:fixa`)) {
      prendeu = !!(await condicao(campaignId, para, "agarrado", true));
      novos.push(efeitoNovo({ id: `${wf}:fixa`, magia: FIXACAO, de, em: para, vertente: 0, texto: "até Escapar, CD 10", feito: prendeu, marca: { c: tiro.parede, token: null, giro: 0 } }));
    }
    if (novos.length) await gravarNaCena(sceneId, [de, para], (e) => novos.reduce((x, efeito) => (x.efeitos.some((y) => y.id === efeito.id) ? x : aplicarComando(x, { t: "porEfeito", efeito })), e));
    if (prendeu) await trazerDaFicha(campaignId, sceneId, para);

    const pede = !acertou ? null : faz.emVolta ? { magia: faz.emVolta.magia, quem: tiro.perto.filter((id) => id !== para) } : faz.flecha === "toxica" && noCorpo ? { magia: FLECHA_TOXICA, quem: [para] } : null;
    if (!pede?.quem.length) return;
    const m = magiaDoCombate(pede.magia)!, contraAtaque = !!faz.emVolta, cd = contraAtaque ? Number(p.totalAtaque) || 0 : cdDe(m, 0), grupo = crypto.randomUUID(), teste = m.teste!;
    for (const id of pede.quem) {
      const t = tokens.find((x) => x.id === id);
      if (!t) continue;
      const c: Conjuracao = {
        id: crypto.randomUUID(), passo: 0, sceneId, rodada: trilha.rodada, tipo: "atingir", de: lutadorDe(eu, txt(p, "atacanteCharacterId")), para: lutadorDe(t), magia: m.slug, escolha: 0, nivel: 1, vertente: 0, cd, esferas: null, arma: null, emObjeto: false,
        lugar: null, alvo: null, porta: null, protegido: false, metros: null, destino: null, origem: null, ...(contraAtaque ? { grupo, contraAtaque: true as const } : {}), teste, testada: teste === "Resistir" ? null : teste as Conjuracao["testada"], resposta: null, freio: 0, liberada: false, dados: [],
        custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null, golpe: { workflowId: wf, grupoId: txt(p, "grupoId") ?? "" },
      };
      await addLog({ campaignId, characterId: c.de.characterId ?? undefined, type: "magia_passo", visibility, payload: { workflowId: c.id, conjuracao: c } });
    }
  } catch (e) { console.error("[tiro] o que o disparo deixa não valeu:", e); }
}
