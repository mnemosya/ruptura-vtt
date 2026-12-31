"use server";

/**
 * ATAQUE CONTESTADO na mesa — o fluxo que faltava entre "rolar a
 * perícia da arma" e "aplicar o dano".
 *
 *   1. `declararAtaqueAction` — o ATACANTE rola o ataque contra o alvo
 *      marcado (ações do token → Atacar). Nasce o cartão no chat,
 *      aguardando defesa.
 *   2. `registrarDefesaAction` — quem controla o ALVO (ou o narrador)
 *      rola a defesa (Esquivar/Bloquear/Aparar/Resistir), ou o narrador
 *      informa o total. Sai a margem de impacto.
 *   3. `resolverDanoAction` — o ATACANTE escolhe a região que a margem
 *      libera (`resolveMarginBand`) e o dano é rolado com o ajuste da
 *      margem (−1 / +1 dado).
 *   4. `avancarDanoAction` (combatePainel.ts) — a mesa do narrador
 *      aplica sozinha; a armadura da região (ou o PD do escudo, se
 *      bloqueou) mitiga. Só espera se alguém ainda pode usar uma
 *      habilidade sobre este dano.
 *
 * Cada passo é um `table_logs` com o MESMO `workflowId` e o payload do
 * passo anterior por inteiro — o feed troca o cartão no lugar
 * (`projetarFeed`). Cada passo também grava uma trava em
 * `campaign_workflow_steps` (único por workflow+passo): dois cliques,
 * duas abas, uma resolução só. Os dados do servidor são a fonte; nada
 * do que o cliente manda é confiado sem reconferir.
 */

import { gravarNaCena, trilhaOuLivre } from "../../acoes/combateServidor";
import { aplicarComando } from "../../combate/modelo";
import type { Efeito } from "../../combate/efeitos";
import { EMBALO } from "../../combate/magias";
import { PECONHA } from "../../combate/noAtaque";
import { type DadoExtra, dadosDosExtras, extrasDe, metadeDe, somaDosExtras, trocaDaDefesaMuda } from "../../combate/troca";
import { distanciaTokens } from "./distanciaTokens";
import { somaCorpoNoDano, somarCorpoNoDano } from "@/lib/character/attackWeapon";
import { danoDosDisparos, efeitoDaRajada, perfilDaRajada } from "@/lib/character/rajada";
import { itemDisplayName } from "@/lib/character/itemDisplayName";
import { comDispersao, dispersaoEm, weaponRangeAt } from "@/lib/character/weaponRange";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { getCharacterForCampaign } from "@/lib/character/storage";
import {
  BODY_REGION_LABELS,
  damageDice,
  normalizeCharacter,
  normalizeItemContent,
  resolveMarginBand,
  rollDamageFormula,
  rollExtraMarginDie,
  type BodyRegion,
} from "@/lib/character";
import { getItem } from "@/lib/content";
import { resolverPericia } from "@/lib/dice";
import { addLog } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import { lerTrilhaDaCenaAtiva } from "@/lib/vtt/sceneStorage";
import { momentoDoAtaque } from "./decisaoDano";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "./comum";
import {
  ATRIBUTOS, DEFESAS, MODIFICADOR_MAX, ataqueEncerrado, dadoNormalValido, lerEntrada, nomePericia, num, parcelasDoTeste, podeAgirPor, travarPasso, txt, type P, type TipoDefesaMesa, ultimaDefesa,
} from "./ataqueComum";
import { seguirSem } from "@/lib/logger";

/* ═════════ 1. declarar ═════════ */

export interface DeclararAtaqueParams {
  campaignId: string;
  /** Token do atacante e do alvo — revalidados pela RPC `read_vtt_action_context`. */
  actorTokenId: string;
  alvoTokenId: string;
  /** Instância da arma; `null` = desarmado. */
  armaInstanceId: string | null;
  armaNome: string;
  /** Rajada: quantos disparos nesta ação (padrão 1), até o X da arma. */
  disparos?: number;
  atributoId: string;
  periciaId: string | null;
  modificador: number;
  /** Faces do ataque já rolado no Console (as mesmas do log da rolagem). */
  dados: number[];
  /** Só para DESARMADO: o dano sai da ação de combate, não de item. */
  desarmado?: { danoFormula: string | null; tipoDano: string | null; subtipoDano: string | null } | null;
}

export async function declararAtaqueAction(params: DeclararAtaqueParams): Promise<ResultadoPainel<TableLogEntry>> {
  const v = await exigirAcessoPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data: ctx, error: erroCtx } = await client.rpc("read_vtt_action_context", { p_actor_id: params.actorTokenId, p_target_id: params.alvoTokenId });
    if (erroCtx || !ctx) return { ok: false, erro: erroCtx?.message ?? "Alvo indisponível." };
    const c = ctx as { sceneId: string; campaignId: string; actorCharacterId: string; alvoTokenId: string | null; alvoCharacterId: string | null; alvoNome: string | null; logVisibility: "public" | "gm" };
    if (c.campaignId !== params.campaignId) return { ok: false, erro: "O token não é desta campanha." };
    if (!c.alvoTokenId) return { ok: false, erro: "Marque um alvo para atacar." };

    const registro = await getCharacterForCampaign(params.campaignId, c.actorCharacterId);
    if (!registro) return { ok: false, erro: "Você não controla este personagem." };
    const atacante = normalizeCharacter(registro.payload);

    const instRange=atacante.inventario?.find(i=>i.id===params.armaInstanceId);
    const docArma = instRange ? await getItem(instRange.itemSlug) : null;
    const rangeItem = docArma ? normalizeItemContent(docArma.payload as P) : null;
    const distance=await distanciaTokens(c.sceneId,params.actorTokenId,c.alvoTokenId);
    const range=distance != null ? weaponRangeAt(rangeItem,distance) : null;
    if(range && !range.allowed)return {ok:false,erro:`Alvo fora do alcance (${range.maximum} m).`};
    const disparos = Math.trunc(params.disparos ?? 1);
    const perfilRajada = perfilDaRajada(rangeItem);
    if (!(disparos >= 1 && disparos <= (perfilRajada?.max ?? 1))) return { ok: false, erro: "Esta arma não faz essa quantidade de disparos." };
    const rajada = efeitoDaRajada(perfilRajada, disparos, distance);
    const modificador = Math.trunc(params.modificador) + (range?.penalty ?? 0) + rajada.penalidade;
    if (!Number.isFinite(modificador) || Math.abs(modificador) > MODIFICADOR_MAX) return { ok: false, erro: "Modificador fora da faixa." };
    const atributoValor = Math.trunc(atacante.atributos[params.atributoId as "corpo"] ?? 0);
    const dados = (params.dados ?? []).map((d) => Math.trunc(d));
    if (!dadoNormalValido(dados)) {
      return { ok: false, erro: "O ataque rola 1d10." };
    }
    const ataque = resolverPericia({
      atributoId: params.atributoId as "corpo",
      atributoNome: ATRIBUTOS[params.atributoId] ?? params.atributoId,
      atributoValor,
      periciaId: params.periciaId ?? undefined,
      periciaValor: params.periciaId ? Math.trunc(atacante.pericias[params.periciaId] ?? 0) : 0,
      modificador,
    }, dados);

    // Dano: da ARMA do inventário do atacante (catálogo publicado);
    // desarmado, o que a ação de combate declara (só número ou dado).
    let danoFormula: string | null = null, tipoDano: string | null = null, subtipoDano: string | null = null, armaNome = params.armaNome;
    if (params.armaInstanceId) {
      const inst = (atacante.inventario ?? []).find((i) => i.id === params.armaInstanceId);
      if (!inst) return { ok: false, erro: "Arma não encontrada no inventário." };
      const modelo = rangeItem;
      const mode = modelo?.modosAtaque?.[0];
      danoFormula = mode?.dado_dano ?? modelo?.danoBase ?? null;
      if (danoFormula) danoFormula = danoDosDisparos(danoFormula, disparos, rajada.bonusPorDisparo);
      if (danoFormula && somaCorpoNoDano(modelo)) danoFormula = somarCorpoNoDano(danoFormula, atacante.atributos.corpo ?? 0);
      tipoDano = mode?.tipo_dano ?? modelo?.tipoDano ?? null;
      subtipoDano = mode?.subtipo_dano ?? modelo?.subtipoDano ?? modelo?.subtiposDanoPossiveis?.[0] ?? null;
      armaNome = itemDisplayName(inst, modelo ?? undefined);
    } else if (params.desarmado) {
      const f = params.desarmado.danoFormula?.trim() ?? null;
      danoFormula = f && /^(\d{1,2}|\d{1,2}d\d{1,2}([+-]\d{1,2})?)$/.test(f.replace(/\s+/g, "")) ? f : null;
      tipoDano = params.desarmado.tipoDano;
      subtipoDano = params.desarmado.subtipoDano;
    }

    const workflowId = crypto.randomUUID(), espalha = dispersaoEm(rangeItem, distance);
    const entrada = await addLog({
      campaignId: params.campaignId,
      characterId: c.actorCharacterId,
      type: "attack_declared",
      visibility: c.logVisibility,
      payload: {
        workflowId,
        atacanteCharacterId: c.actorCharacterId,
        atacanteNome: registro.name,
        actorTokenId: params.actorTokenId,
        alvoTokenId: c.alvoTokenId,
        alvoCharacterId: c.alvoCharacterId,
        alvoNome: c.alvoNome,
        armaNome,
        armaInstanceId: params.armaInstanceId,
        disparos,
        danoFormula,
        tipoDano,
        subtipoDano,
        ...(rangeItem?.propertySlugs.includes("perfuracao") ? { perfuracao: true } : {}),
        ...(espalha ? { dispersao: espalha } : {}),
        dadosAtaque: ataque.dados,
        parcelasAtaque: parcelasDoTeste(ataque, params.periciaId, atacante),
        modificadorAtaque: ataque.modificador,
        periciaAtaque: params.periciaId ? nomePericia(params.periciaId) : null,
        totalAtaque: ataque.total,
        source: "vtt_ataque_contestado",
      },
    });
    return { ok: true, dados: entrada };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao declarar o ataque.") };
  }
}

/* ═════════ 2. defender ═════════ */

export interface RegistrarDefesaParams {
  campaignId: string;
  /** `table_logs.id` do passo atual do ataque. */
  logId: string;
  /** Rolar uma defesa da regra… */
  defesa?: TipoDefesaMesa;
  modificador?: number;
  /** Faces roladas na mesa 3D por quem defende — conferidas: o teste rola 1d10. */
  dados?: number[];
  /** …ou (só o narrador) informar o total. */
  total?: number;
}

export async function registrarDefesaAction(params: RegistrarDefesaParams): Promise<ResultadoPainel<TableLogEntry>> {
  const v = await exigirAcessoPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  const ehNarrador = v.acesso.role === "narrator";
  try {
    const entrada = await lerEntrada(params.campaignId, params.logId);
    if (!entrada) return { ok: false, erro: "Este ataque não está mais disponível." };
    const p = entrada.payload as P;
    const workflowId = txt(p, "workflowId") ?? entrada.id;
    const totalAtaque = num(p, "totalAtaque");
    if (totalAtaque == null) return { ok: false, erro: "Este ataque não tem total de ataque." };
    if (num(p, "totalDefesa") != null) return { ok: false, erro: "A defesa já foi registrada." };
    const alvoId = txt(p, "alvoCharacterId");

    let totalDefesa: number, dadosDefesa: number[] = [], parcelasDefesa: { nome: string; valor: number }[] = [], modificadorDefesa: number | null = null, defesaNome: string, bloqueou = false, origem: "rolagem" | "narrador";
    if (params.total != null) {
      if (!ehNarrador) return { ok: false, erro: "Só o narrador informa o total da defesa." };
      const t = Math.trunc(params.total);
      if (!Number.isFinite(t) || t < -20 || t > 60) return { ok: false, erro: "Total de defesa fora da faixa." };
      totalDefesa = t; defesaNome = "Defesa informada"; origem = "narrador";
    } else {
      const def = params.defesa ? DEFESAS[params.defesa] : null;
      if (!def) return { ok: false, erro: "Escolha uma defesa." };
      if (!(await podeAgirPor(params.campaignId, ehNarrador, alvoId))) return { ok: false, erro: "Só quem controla o alvo (ou o narrador) rola a defesa." };
      // Token sem ficha (só o narrador passa de `podeAgirPor`): rola o 1d10 sem atributo nem perícia.
      const registro = alvoId ? await getCharacterForCampaign(params.campaignId, alvoId) : null;
      if (alvoId && !registro) return { ok: false, erro: "Ficha do alvo indisponível." };
      const mod = Math.trunc(params.modificador ?? 0);
      if (Math.abs(mod) > MODIFICADOR_MAX) return { ok: false, erro: "Modificador fora da faixa." };
      const alvo = registro ? normalizeCharacter(registro.payload) : null;
      if (!params.dados) return { ok: false, erro: "Role 1d10 de defesa na mesa." };
      const faces = params.dados.map((d) => Math.trunc(d));
      if (!dadoNormalValido(faces)) return { ok: false, erro: "A defesa rola 1d10." };
      const r = resolverPericia({
        atributoId: def.atributo as "corpo", atributoNome: ATRIBUTOS[def.atributo] ?? def.atributo,
        atributoValor: Math.trunc(alvo?.atributos[def.atributo as "corpo"] ?? 0),
        periciaId: def.pericia, periciaValor: Math.trunc(alvo?.pericias[def.pericia] ?? 0), modificador: mod,
      }, faces);
      totalDefesa = r.total; dadosDefesa = r.dados; modificadorDefesa = r.modificador; parcelasDefesa = parcelasDoTeste(r, def.pericia, alvo); defesaNome = def.nome; bloqueou = def.bloqueia; origem = "rolagem";
    }

    const margem = totalAtaque - totalDefesa;
    const faixa = resolveMarginBand(margem);
    if (!(await travarPasso(params.campaignId, workflowId, "defesa", entrada.id, { totalDefesa, margem }))) {
      return { ok: false, erro: "A defesa já foi registrada." };
    }
    const nova = await addLog({
      campaignId: params.campaignId,
      // O cartão é do ATACANTE do começo ao fim — é por ele que o
      // retrato do cabeçalho é buscado.
      characterId: txt(p, "atacanteCharacterId") ?? undefined,
      type: "attack_defended",
      visibility: entrada.visibility,
      payload: {
        ...p,
        workflowId,
        defesaNome,
        defesaOrigem: origem,
        dadosDefesa,
        parcelasDefesa,
        modificadorDefesa,
        totalDefesa,
        bloqueou,
        margem,
        faixaMargem: faixa.band,
        regioesPermitidas: faixa.allowedRegions,
        acertou: faixa.band !== "miss",
      },
    });
    return { ok: true, dados: nova };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao registrar a defesa.") };
  }
}

/* ═════════ 3. região e dano ═════════ */

export async function resolverDanoAction(params: {
  campaignId: string;
  logId: string;
  /** `null` = o escudo segurou: não há Região nem ajuste da margem. */
  regiao: BodyRegion | null;
  /** Faces roladas na mesa 3D pelo atacante (já com o dado extra do crítico). */
  dados?: number[];
  /** O d4 de cada magia que mexe no dano deste golpe. */
  extras?: number[];
}): Promise<ResultadoPainel<TableLogEntry>> {
  const v = await exigirAcessoPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  const ehNarrador = v.acesso.role === "narrator";
  try {
    const pedida = await lerEntrada(params.campaignId, params.logId);
    if (!pedida) return { ok: false, erro: "Este ataque não está mais disponível." };
    // O narrador pode ter corrigido a defesa enquanto o dano caía: vale a última.
    const [entrada, encerrado] = pedida.payload.troca === true ? await Promise.all([ultimaDefesa(params.campaignId, pedida), ataqueEncerrado(params.campaignId, txt(pedida.payload, "workflowId"))]) : [pedida, false];
    if (encerrado) return { ok: false, erro: "O narrador encerrou este ataque." };
    const p = entrada.payload as P;
    const workflowId = txt(p, "workflowId") ?? entrada.id;
    if (!(await podeAgirPor(params.campaignId, ehNarrador, txt(p, "atacanteCharacterId")))) {
      return { ok: false, erro: "Só quem atacou (ou o narrador) escolhe a região." };
    }
    const margem = num(p, "margem");
    if (margem == null) return { ok: false, erro: "A defesa ainda não foi registrada." };
    if (p.troca === true && trocaDaDefesaMuda(p)) return { ok: false, erro: "Quem se defendeu ainda escolhe o dado." };
    const faixa = resolveMarginBand(margem);
    const { regiao } = params;
    const naCobertura = p.troca === true && !!p.naCobertura, noEscudo = p.troca === true && (p.bloqueou === true || naCobertura);
    if (noEscudo ? regiao !== null : faixa.band === "miss") return { ok: false, erro: naCobertura ? "A cobertura segurou este ataque." : noEscudo ? "O escudo segurou este ataque." : "O ataque errou." };
    if (!noEscudo && (!regiao || !faixa.allowedRegions.includes(regiao))) {
      return { ok: false, erro: regiao ? `A margem ${margem} não libera ${BODY_REGION_LABELS[regiao]}.` : "Escolha a Região." };
    }
    const formula = txt(p, "danoFormula");
    if (!formula) return { ok: false, erro: "A arma não tem dano estruturado — role o dano manualmente." };

    const critico = !noEscudo && faixa.modifierType === "extraDie";
    const fixoDaMargem = !noEscudo && faixa.modifierType === "flat" ? faixa.flatModifier : 0;
    const pedido = damageDice(formula, critico);
    let bruto: number, ajuste: number, facesDano: number[] = [];
    if (pedido && pedido.quantidade > 0 && pedido.quantidade <= 100 && pedido.lados >= 2 && pedido.lados <= 100) {
      // Todo dado cai na mesa: aqui nada é sorteado às escondidas.
      if (!params.dados) return { ok: false, erro: `Role ${pedido.quantidade}d${pedido.lados} de dano na mesa.` };
      // Cada face fica guardada para Rerrolar Dano.
      const faces = params.dados.map((d) => Math.trunc(d));
      if (faces.length !== pedido.quantidade || faces.some((d) => !(d >= 1 && d <= pedido.lados))) {
        return { ok: false, erro: `O dano pede ${pedido.quantidade}d${pedido.lados}.` };
      }
      facesDano = faces;
      const base = faces.slice(0, critico ? -1 : undefined).reduce((a, b) => a + b, 0) + pedido.mod;
      bruto = Math.max(0, base);
      ajuste = critico ? faces[faces.length - 1] : fixoDaMargem;
    } else {
      // Dano fixo (desarmado) vale como está. Fórmula fora do comum fora da troca: rola aqui.
      const fixo = /^\d+$/.test(formula.trim()) ? Number(formula.trim()) : null;
      if (fixo === null && p.troca === true) return { ok: false, erro: `Não entendi o dano "${formula}" desta arma.` };
      bruto = fixo ?? rollDamageFormula(formula);
      ajuste = critico ? rollExtraMarginDie(formula) ?? 0 : fixoDaMargem;
    }
    // Uma vez por rodada: se outro golpe já usou o efeito, este vai sem ele, e o dado que veio a mais não conta.
    const cena = txt(p, "sceneId"), naCena = cena ? await trilhaOuLivre(cena, []) : null;
    const vieram = extrasDe(p), jaUsado = (x: DadoExtra) => !!x.efeitoId && !!naCena?.efeitos.some((e) => e.id === x.efeitoId && e.usadoEm === naCena.rodada);
    const extras = vieram.filter((x) => !jaUsado(x)), pedidos = dadosDosExtras(extras);
    const mandadas = params.extras ?? [], todas = dadosDosExtras(vieram).length;
    let lida = 0;
    const servem = mandadas.length === todas && todas !== pedidos.length ? vieram.flatMap((x) => { const n = x.n ?? 1, dele = mandadas.slice(lida, lida + n); lida += n; return jaUsado(x) ? [] : dele; }) : mandadas;
    const facesExtras = pedidos.map((_, i) => Math.trunc(servem[i] ?? 0));
    if (facesExtras.some((d, i) => !(d >= 1 && d <= pedidos[i]))) return { ok: false, erro: `Role ${pedidos.map((l) => `1d${l}`).join(" + ")} de ${extras.map((x) => x.nome).join(" e ")} na mesa.` };
    const comExtras = bruto + somaDosExtras(extras, facesExtras), dano = comDispersao(Math.max(0, comExtras + ajuste), metadeDe(p));
    bruto = Math.max(0, comExtras);

    const [atacante, trilha] = await Promise.all([
      txt(p, "atacanteCharacterId") ? getCharacterForCampaign(params.campaignId, txt(p, "atacanteCharacterId")!) : null,
      lerTrilhaDaCenaAtiva(params.campaignId).catch(seguirSem("ataquePainel.lerTrilhaDaCenaAtiva", null)) as Promise<{ rodada?: number } | null>,
    ]);
    if (!(await travarPasso(params.campaignId, workflowId, "dano_rolado", entrada.id, { dano, regiao }))) {
      return { ok: false, erro: "O dano já foi rolado." };
    }
    // Uma vez por rodada: o Revestimento já deu o que tinha a dar.
    const usados = extras.flatMap((x) => (x.efeitoId ? [x.efeitoId] : []));
    let toxina: { de: string; vertente: number } | null = null, gastos: Efeito[] = [];
    if (cena && (usados.length || txt(p, "armaInstanceId"))) await gravarNaCena(cena, [], (e) => {
      // O Embalo e a dose na arma acabam quando o golpe acerta; o resto vale de novo na próxima rodada.
      const x = usados.reduce((y, efeitoId) => aplicarComando(y, y.efeitos.some((q) => q.id === efeitoId && q.magia === EMBALO) ? { t: "tirarEfeito", efeitoId } : { t: "mudarEfeito", efeitoId, mudar: { usadoEm: y.rodada } }), e);
      const dose = regiao ? x.efeitos.find((q) => q.magia === PECONHA && !!q.arma && q.arma.id === txt(p, "armaInstanceId") && q.em === txt(p, "actorTokenId")) : undefined;
      gastos = e.efeitos.filter((q) => usados.includes(q.id) || q.id === dose?.id);
      toxina = dose ? { de: dose.de, vertente: dose.vertente } : null;
      return dose ? aplicarComando(x, { t: "tirarEfeito", efeitoId: dose.id }) : x;
    }).catch(() => null);
    const nova = await addLog({
      campaignId: params.campaignId,
      characterId: txt(p, "atacanteCharacterId") ?? undefined,
      type: "attack_resolved",
      visibility: entrada.visibility,
      payload: {
        ...p,
        workflowId, extras,
        ...(regiao ? { regiao, regiaoRotulo: BODY_REGION_LABELS[regiao] } : {}),
        danoBrutoRolado: bruto,
        dadosDano: facesDano,
        ...(facesExtras.length ? { dadosExtras: facesExtras } : {}), ...(toxina ? { toxina } : {}), ...(gastos.length ? { gastos } : {}),
        ajusteMargem: ajuste,
        dano,
        danoTipo: txt(p, "subtipoDano") ?? txt(p, "tipoDano"),
        danoDireto: true,
        atacanteEhPn: atacante?.payload.metadados?.tipo_personagem === "pn",
        momento: momentoDoAtaque(v.acesso.campaign, atacante?.payload.current_round, trilha?.rodada),
      },
    });
    return { ok: true, dados: nova };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao rolar o dano.") };
  }
}
