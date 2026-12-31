import "server-only";

/**
 * O que a habilidade da arma faz depois do golpe: a lâmina sintoniza, o alvo
 * perde uma Reação, a carga de Vitalidade entra. Tudo fica na mesa com o id
 * começando no `workflowId`, e o Desfazer do golpe (`voltarDoTiro`) devolve.
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { addLog } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import { linhaParaTokenVtt } from "@/lib/vtt/sceneStorage";
import { comoMesa } from "@/lib/vtt/comoMesa";
import { emMetros } from "../combate/area";
import { CADENCIA, COLHEITA, CONDUCAO, FERIDA, IMPULSO, NEUROCHOQUE, RASTREADORA, SECRECAO, UPPERCUT } from "../combate/arsenalNoMapa";
import type { Conjuracao } from "../combate/conjuracao";
import { type Efeito, efeitoNovo } from "../combate/efeitos";
import { marcaNova } from "../combate/estado";
import { ARCO_VOLTAICO, CADENCIA_NO_GOLPE, FULMINANTE, MAXIMO_VITALIDADE, METROS_DO_PULSO, RUINA, VIBORA, VORAGEM, derrubam, habilidadeDeJson, sintonizar, vitalidadeDe } from "../combate/familias";
import { cdDe, magiaDoCombate } from "../combate/magias";
import { ehFora } from "../combate/fora";
import { type EstadoTrilha, aplicarComando, reacoesRestantes } from "../combate/modelo";
import { DESVIO_NO_DANO, type Origem, extraDoDesvio, porDestino } from "../combate/serpentina";
import { type DadoExtra, type Lutador, atingiu, extrasDe } from "../combate/troca";
import { espelharNasFichas, gravar, gravarNaCena, tokensDaCena } from "./combateServidor";
import { condicao, trazerDaFicha } from "./corpoServidor";
import { type Quem, estadoDe, lutadorDe } from "./trocaServidor";
import { seguirSem } from "@/lib/logger";

type P = Record<string, unknown>;
const txt = (p: P, k: string): string | null => (typeof p[k] === "string" && p[k] ? p[k] as string : null);
const num = (p: P, k: string): number | null => (typeof p[k] === "number" && Number.isFinite(p[k]) ? p[k] as number : null);
/** O registro do Pulso Batedor, que só quem atirou e o narrador recebem. */
export const PULSO_NO_REGISTRO = "arma_pulso";

/** `golpe`: o que entrou nos PV e se a pessoa caiu; `null` = o golpe não a atingiu. Chamar de novo não repete nada. */
export async function depoisDaHabilidade(campaignId: string, p: P, golpe: { dano: number; caiu: boolean } | null): Promise<void> {
  const h = habilidadeDeJson(p.habilidade), sceneId = txt(p, "sceneId"), wf = txt(p, "workflowId"), de = txt(p, "actorTokenId"), quem = p.alvoOriginal as Lutador | undefined, para = quem?.tokenId;
  const slug = (p.armaUsada as { slug?: string } | undefined)?.slug ?? null, arma = txt(p, "armaInstanceId");
  if (!sceneId || !wf || !de || !para || !arma || p.source === undefined) return;
  try {
    if (h?.escolhas.includes("pulso")) await pulsar(campaignId, sceneId, wf, de, para, txt(p, "atacanteCharacterId"));
    if (!golpe || p.bloqueou === true || p.naCobertura) return;
    const com = (x: string) => !!h?.escolhas.includes(x), feriu = golpe.dano > 0, hostil = !!quem && quem.pn !== (p.atacante as Lutador | undefined)?.pn, laDele = { id: arma, nome: txt(p, "armaNome") ?? "Arma" };
    let derrubou = false;
    if (derrubam(h?.escolhas ?? []) && (p.faixaMargem === "standard" || p.faixaMargem === "critical")) derrubou = !!(await condicao(campaignId, para, "caido", true));
    let toxina = false;
    const g = await gravarNaCena(sceneId, [de, para], (e) => {
      toxina = false;
      const fora = ehFora(e);
      const novo = (nome: string) => `${wf}:${nome}`, tem = (nome: string) => e.efeitos.some((x) => x.id === novo(nome)), // Sem combate não há rodada que encerre: só fica o que dura a cena, e o que o Desfazer precisa achar.
        por = (x: EstadoTrilha, efeito: Efeito | null): EstadoTrilha => (efeito && (!fora || !efeito.ate || efeito.magia === UPPERCUT) ? aplicarComando(x, { t: "porEfeito", efeito }) : x);
      const ateODele = { rodada: e.rodada + 1, janela: "lentos" as const };
      let x = e;
      if (h?.sintoniza && !tem("sintonia")) x = por(x, sintonizar(x.efeitos, { id: novo("sintonia"), de, alvo: para, golpeou: arma, fica: h.sintoniza }));
      if (h?.ressoa && !tem("cadencia") && extrasDe(p).some((q) => q.nome === CADENCIA_NO_GOLPE)) x = por(x, efeitoNovo({ id: novo("cadencia"), magia: CADENCIA, de, em: para, vertente: 0, arma: laDele, ate: ateODele }));
      if (com("rastreadora") && !tem("marca")) { const antes = x.efeitos.filter((q) => q.magia === RASTREADORA && q.de === de); x = por(x, efeitoNovo({ id: novo("marca"), magia: RASTREADORA, de, em: para, vertente: 0, texto: "até o fim da cena", ...(antes.length ? { antes } : {}) })); }
      if (com("neurochoque") && !tem("neurochoque")) {
        const q = x.participantes.find((y) => y.id === para), perde = !!q && reacoesRestantes(q) > 0;
        if (perde) x = aplicarComando(x, { t: "reagir", id: para });
        x = por(x, efeitoNovo({ id: novo("neurochoque"), magia: NEUROCHOQUE, de, em: para, vertente: 0, feito: perde, ate: { rodada: e.rodada, janela: "lentos" } }));
      }
      if (derrubam(h?.escolhas ?? []) && !tem("uppercut") && derrubou) x = por(x, efeitoNovo({ id: novo("uppercut"), magia: UPPERCUT, de, em: para, vertente: 0, feito: true, ate: { rodada: e.rodada, janela: "lentos" } }));
      if (!fora && slug === ARCO_VOLTAICO && ((num(p, "disparos") ?? 1) > 1 || (num(p, "grupoTamanho") ?? 1) > 1) && x.participantes.some((q) => q.id === para) && !estadoDe(x, para).marcas.some((m) => m.nome === "Varredura Voltaica"))
        x = aplicarComando(x, { t: "marca", id: para, marca: marcaNova({ id: novo("voltaica"), nome: "Varredura Voltaica", valor: -1, onde: "defesa", ate: e.rodada + 1, fica: true, noInicio: true }) });
      if (slug === FULMINANTE && p.corpoACorpo === true && !tem("conducao")) x = por(x, efeitoNovo({ id: novo("conducao"), magia: CONDUCAO, de, em: para, vertente: 0, nivel: num(p, "totalAtaque") ?? 10, arma: laDele, ate: { rodada: e.rodada, janela: "lentos" } }));
      if (feriu && slug === RUINA && !tem("ferida")) { const antes = x.efeitos.filter((q) => q.magia === FERIDA && q.em === para); x = por(x, efeitoNovo({ id: novo("ferida"), magia: FERIDA, de, em: para, vertente: 0, ate: ateODele, ...(antes.length ? { antes } : {}) })); }
      if (feriu && slug === VIBORA && !x.efeitos.some((q) => q.magia === SECRECAO && q.em === para)) { toxina = true; x = por(x, efeitoNovo({ id: novo("secrecao"), magia: SECRECAO, de, em: para, vertente: 0, ate: { rodada: e.rodada, janela: "lentos" } })); }
      if (feriu && hostil && slug === VORAGEM && !tem("colheita")) {
        const atual = vitalidadeDe(x.efeitos, de, arma);
        if (atual?.usadoEm !== e.rodada && (atual?.esferas ?? 0) < MAXIMO_VITALIDADE) x = por(x, efeitoNovo({ id: novo("colheita"), magia: COLHEITA, de, em: de, vertente: 0, arma: laDele, esferas: (atual?.esferas ?? 0) + 1, usadoEm: e.rodada, texto: "até o fim da cena", ...(atual ? { antes: [atual] } : {}) }));
      }
      if (golpe.caiu && hostil && h?.outra && !x.efeitos.some((q) => q.magia === IMPULSO && q.em === de)) x = por(x, efeitoNovo({ id: novo("impulso"), magia: IMPULSO, de, em: de, vertente: 0, arma: h.outra, texto: "neste turno" }));
      return x;
    });
    if (g.ok && com("neurochoque")) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("habilidadeServidor.espelharNasFichas"));
    if (derrubou) await trazerDaFicha(campaignId, sceneId, para);
    if (g.ok && toxina) await abrirTeste(campaignId, p, { magia: SECRECAO, sceneId, wf, de, para, cd: cdDe(magiaDoCombate(SECRECAO)!, 0), rodada: g.depois.rodada });
  } catch (e) { console.error("[habilidade] o que a arma deixa não valeu:", e); }
}

/** O teste de Vigor de quem foi atingido. */
async function abrirTeste(campaignId: string, p: P, x: { magia: string; sceneId: string; wf: string; de: string; para: string; cd: number; rodada: number }): Promise<void> {
  const tokens = await tokensDaCena(x.sceneId, [x.de, x.para]), eu = tokens.find((t) => t.id === x.de), alvo = tokens.find((t) => t.id === x.para);
  if (!eu || !alvo) return;
  const c: Conjuracao = {
    id: crypto.randomUUID(), passo: 0, sceneId: x.sceneId, rodada: x.rodada, tipo: "atingir", de: lutadorDe(eu, txt(p, "atacanteCharacterId")), para: lutadorDe(alvo), magia: x.magia, escolha: 0, nivel: 1, vertente: 0, cd: x.cd, esferas: null, arma: null, emObjeto: false,
    lugar: null, alvo: null, porta: null, protegido: false, metros: null, destino: null, origem: null, teste: "Vigor", testada: "Vigor", resposta: null, freio: 0, liberada: false, dados: [],
    custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null, golpe: { workflowId: x.wf, grupoId: txt(p, "grupoId") ?? "" },
  };
  await addLog({ campaignId, characterId: c.de.characterId ?? undefined, type: "magia_passo", visibility: "public", payload: { workflowId: c.id, conjuracao: c } });
}

/** Pulso Batedor: quantas criaturas há em volta do impacto e onde, mais ou menos. Só a mesa sabe de quem está escondido, e só quem atirou recebe. */
async function pulsar(campaignId: string, sceneId: string, wf: string, de: string, para: string, characterId: string | null): Promise<void> {
  const fazer = async () => {
    const client = await getScopedTableClient(), { data: ja } = await client.from("table_logs").select("id").eq("campaign_id", campaignId).eq("type", PULSO_NO_REGISTRO).eq("payload->>workflowId", wf).limit(1);
    if (ja?.length) return true;
    const lidos = (await tokensDaCena(sceneId)).map((t) => ({ id: t.id, t: linhaParaTokenVtt(t as unknown as Record<string, unknown>) })), alvo = lidos.find((x) => x.id === para)?.t;
    if (!alvo) return true;
    const c = { q: alvo.q + (alvo.offsetQ ?? 0), r: alvo.r + (alvo.offsetR ?? 0) }, m = emMetros(c);
    // Aproximada: a casa em que cada um está, sem dizer quem é.
    const pontos = lidos.filter((x) => x.id !== para && x.id !== de).flatMap(({ t }) => { const q = emMetros({ q: t.q, r: t.r }); return Math.hypot(q.x - m.x, q.y - m.y) <= METROS_DO_PULSO ? [{ q: Math.round(t.q), r: Math.round(t.r) }] : []; });
    await addLog({ campaignId, characterId: characterId ?? undefined, type: PULSO_NO_REGISTRO, visibility: "gm", payload: { workflowId: wf, sceneId, deTokenId: de, em: c, pontos } });
    return true;
  };
  await comoMesa(campaignId, sceneId, fazer);
}

/** Para onde quem atacou mandou os disparos deste golpe. */
interface Segundo { alvo: Lutador; disparos: number; defesaSozinha?: string }
const segundosDe = (p: P): Segundo[] => (Array.isArray(p.segundos) ? p.segundos as Segundo[] : []);
/** O que é só do golpe direto e não passa para o segundo impacto. */
const SO_DO_DIRETO = ["segundos", "danosDoDesvio", "doTiro", "paGasto", "municaoGasta", "defesaSozinha", "pontoCego", "quique", "vez", "reabriu", "sobressalto", "defletir", "gastos", "custoDaDefesa"];

/**
 * Trajetória Serpentina: põe na mesa o que os desvios escolhidos pedem agora. Quem só recebe o
 * desvio ganha um golpe com metade do dano; em quem o tiro já acertou, a metade soma no golpe dele.
 * Se quem desviava deixa de ser atingido, o desvio sai de cena. `grupo`: o passo mais novo de cada golpe.
 */
export async function ajustarDesvios(campaignId: string, q: Quem, grupo: readonly TableLogEntry[], escrever: (campaignId: string, q: Quem, base: Pick<TableLogEntry, "visibility">, type: string, payload: P) => Promise<TableLogEntry>, semDefesa: (p: P) => P, voltar: (l: TableLogEntry) => Promise<void>): Promise<TableLogEntry[]> {
  if (grupo.some((l) => l.type !== "attack_declared" && l.type !== "attack_defended")) return [];
  const doDesvio = (l: TableLogEntry) => !!habilidadeDeJson(l.payload.habilidade)?.desvioDe, quemE = (l: TableLogEntry) => (l.payload.alvoOriginal as Lutador).tokenId;
  const diretos = grupo.filter((l) => !doDesvio(l)), segundos = grupo.filter(doDesvio);
  const origens = diretos.filter((l) => l.type === "attack_defended" && atingiu(l.payload));
  const pedidos = porDestino(origens.flatMap((l) => segundosDe(l.payload).map((s) => ({ de: quemE(l), para: s.alvo.tokenId, disparos: s.disparos })))), novos: TableLogEntry[] = [];
  const formulaDe = (d: { disparos: number; origens: Origem[] }): string | null => { const f = origens.find((l) => quemE(l) === d.origens[0].tokenId)?.payload.danosDoDesvio; return Array.isArray(f) ? (f as string[])[d.disparos - 1] ?? null : null; };
  const habilidadeCom = (p: P, dele: Origem[] | null): P => { const { origens: _saem, ...h } = (p.habilidade ?? { escolhas: [] }) as P; return { ...h, ...(dele ? { origens: dele } : {}) }; };

  for (const l of diretos) {
    if (l.type !== "attack_defended") continue;
    const p = l.payload, d = atingiu(p) ? pedidos.find((x) => x.para === quemE(l)) ?? null : null, extra = d && extraDoDesvio(formulaDe(d));
    const outros = (Array.isArray(p.extras) ? p.extras as DadoExtra[] : []).filter((x) => x.nome !== DESVIO_NO_DANO), extras = extra ? [...outros, extra] : outros, dele = extra ? d!.origens : null;
    if (JSON.stringify([p.extras ?? [], (p.habilidade as P | null)?.origens ?? null]) === JSON.stringify([extras, dele])) continue;
    novos.push(await escrever(campaignId, q, l, l.type, { ...p, extras, habilidade: habilidadeCom(p, dele) }));
  }
  const soDesvio = pedidos.filter((d) => !diretos.some((l) => quemE(l) === d.para));
  for (const l of segundos) {
    const d = soDesvio.find((x) => x.para === quemE(l));
    if (!d) { await voltar(l); novos.push(await escrever(campaignId, q, l, "attack_cancelled", { ...l.payload })); continue; }
    if (JSON.stringify(habilidadeDeJson(l.payload.habilidade)?.origens ?? []) !== JSON.stringify(d.origens)) novos.push(await escrever(campaignId, q, l, l.type, { ...l.payload, disparos: d.disparos, danoFormula: formulaDe(d), habilidade: habilidadeCom(l.payload, d.origens) }));
  }
  let indice = Math.max(...grupo.map((l) => num(l.payload, "grupoIndice") ?? 0));
  for (const d of soDesvio) {
    if (segundos.some((l) => quemE(l) === d.para)) continue;
    const base = origens.find((l) => quemE(l) === d.origens[0].tokenId)!, s = segundosDe(base.payload).find((x) => x.alvo.tokenId === d.para)!;
    const ficam = Object.fromEntries(Object.entries(semDefesa(base.payload)).filter(([k]) => !SO_DO_DIRETO.includes(k)));
    novos.push(await escrever(campaignId, q, base, "attack_declared", {
      ...ficam, workflowId: crypto.randomUUID(), grupoIndice: ++indice, alvoOriginal: s.alvo, alvoTokenId: s.alvo.tokenId, alvoCharacterId: s.alvo.characterId, alvoNome: s.alvo.nome,
      ...(s.defesaSozinha ? { defesaSozinha: s.defesaSozinha } : {}), disparos: d.disparos, danoFormula: formulaDe(d), metade: true, habilidade: { escolhas: [], desvioDe: txt(base.payload, "grupoId"), origens: d.origens },
    }));
  }
  return novos;
}

/** O que a habilidade tirou de alguém volta junto com o golpe. `sairam`: os efeitos que o Desfazer está tirando. */
export async function devolverDaHabilidade(campaignId: string, sceneId: string, sairam: readonly Efeito[]): Promise<void> {
  const caido = sairam.find((e) => e.magia === UPPERCUT && e.feito && e.em), choque = sairam.find((e) => e.magia === NEUROCHOQUE && e.feito && e.em);
  if (caido) { await condicao(campaignId, caido.em!, "caido", false); await trazerDaFicha(campaignId, sceneId, caido.em!); }
  if (choque) {
    const g = await gravar(sceneId, (e) => { const x = e.participantes.find((q) => q.id === choque.em); return x && choque.ate?.rodada === e.rodada ? aplicarComando(e, { t: "reacoes", id: x.id, gastas: Math.max(0, x.reacoesGastas - 1) }) : e; });
    if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("habilidadeServidor.espelharNasFichas"));
  }
}
