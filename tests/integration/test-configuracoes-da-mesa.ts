/**
 * Configurações da mesa, do lado do servidor: o que cada ajuste recusa
 * ao JOGADOR, e as ações de Gerenciar (passar a narração, arquivar,
 * excluir).
 *
 * Duas contas descartáveis e uma campanha descartável, criadas aqui e
 * apagadas no fim. Nenhuma conta ou campanha existente é tocada.
 *
 *   npm run test:configuracoes-da-mesa
 */

import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local" });

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { clienteAdministrativo, criarContaDeTeste, exigirStubDeCookies, usarSessao } from "../../scripts/dev/sessaoDeTeste";
import { createCampaign, getCampaign } from "../../src/lib/table/storage";
import { resolveCampaignAccess } from "../../src/lib/campaign/access";
import { lerAjustes, type AjustesDaCampanha } from "../../src/lib/campaign/ajustes";
import {
  arquivarCampanhaAction, definirAjustesAction, excluirCampanhaAction, passarNarracaoAction,
} from "../../src/features/vtt/acoes/campanhaActions";
import { criarMeuPersonagemAction, lerPersonagensParaTrazerAction } from "../../src/features/vtt/painel/acoes/personagensPainel";
import { comprarNoMercadoAction } from "../../src/features/vtt/painel/acoes/consolePainel";
import { criarMarcaAction, criarMedicaoAction } from "../../src/features/vtt/acoes/sceneActions";

const admin = clienteAdministrativo();
let feitos = 0;
const ok = (o: string) => { feitos += 1; console.log(`  ok  ${o}`); };

async function main(): Promise<void> {
  console.log("=== test-configuracoes-da-mesa ===\n");
  await exigirStubDeCookies("test:configuracoes-da-mesa");

  const narradora = await criarContaDeTeste(admin, { prefixo: "teste-config-n", nome: "Narradora do teste" });
  const jogadora = await criarContaDeTeste(admin, { prefixo: "teste-config-j", nome: "Jogadora do teste" });
  let campaignId: string | null = null;

  const como = (quem: typeof narradora) => usarSessao(quem.tokens);
  const ajustar = async (mudanca: Partial<AjustesDaCampanha>) => {
    como(narradora);
    const r = await definirAjustesAction(campaignId!, mudanca);
    assert.equal(r.ok, true, r.erro);
    como(jogadora);
  };

  try {
    como(narradora);
    const campanha = await createCampaign("__TESTE_CONFIGURACOES_DA_MESA__");
    campaignId = campanha.id;
    const membro = await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogadora.userId, role: "player", status: "active" });
    assert.equal(membro.error, null, membro.error?.message);

    // ── Ajustes: gravar e ler ──
    assert.deepEqual(lerAjustes(campanha.ajustes).quemCria, "todos");
    const gravado = await definirAjustesAction(campaignId, { medir: false });
    assert.equal(gravado.ok && gravado.dados?.ajustes.medir, false);
    assert.equal(lerAjustes((await getCampaign(campaignId))?.ajustes).medir, false);
    assert.equal((await definirAjustesAction(campaignId, { inventado: true } as never)).ok, false);
    ok("narradora grava um ajuste, e chave desconhecida é recusada");

    como(jogadora);
    assert.equal((await resolveCampaignAccess(campaignId)).kind === "ok" && "player", "player");
    assert.equal((await definirAjustesAction(campaignId, { medir: true })).ok, false);
    ok("jogadora não grava ajuste");

    // ── Quem cria personagem ──
    await ajustar({ quemCria: "narrador" });
    const recusado = await criarMeuPersonagemAction(campaignId, "Recusado");
    assert.equal(recusado.ok, false);
    assert.match(recusado.erro ?? "", /só o narrador cria personagem/);
    await ajustar({ quemCria: "todos" });
    const criado = await criarMeuPersonagemAction(campaignId, "Da jogadora");
    assert.equal(criado.ok, true, criado.erro);
    ok("quem cria: recusa a jogadora com 'Só o narrador' e deixa com 'Narrador e jogadores'");

    // ── Personagens de outras campanhas ──
    await ajustar({ aceitaTrazidos: false });
    const semTrazer = await lerPersonagensParaTrazerAction(campaignId);
    assert.equal(semTrazer.ok, false);
    assert.match(semTrazer.erro ?? "", /não aceita personagens de outras campanhas/);
    await ajustar({ aceitaTrazidos: true });
    const comTrazer = await lerPersonagensParaTrazerAction(campaignId);
    assert.equal(comTrazer.ok, true, comTrazer.erro);
    ok("trazer personagem: fecha e abre para a jogadora");

    // ── Medir e marcar ── (a recusa vem antes de qualquer leitura da cena)
    await ajustar({ medir: false, marcar: false });
    const marca = await criarMarcaAction({ campaignId } as never);
    assert.match(marca.erro ?? "", /só o narrador marca no mapa/);
    const medida = await criarMedicaoAction({ campaignId } as never);
    assert.match(medida.erro ?? "", /só o narrador mede no mapa/);
    como(narradora);
    assert.doesNotMatch((await criarMarcaAction({ campaignId } as never).catch((e: Error) => ({ erro: e.message }))).erro ?? "", /só o narrador marca/);
    ok("medir e marcar: recusados à jogadora, não à narradora");

    // ── Mercado ──
    await ajustar({ mercadoAberto: false });
    const compra = await comprarNoMercadoAction(campaignId, randomUUID(), "qualquer", 1, 0);
    assert.match(compra.erro ?? "", /Mercado está fechado/);
    await ajustar({ mercadoAberto: true });
    const compraAberta = await comprarNoMercadoAction(campaignId, randomUUID(), "qualquer", 1, 0);
    assert.doesNotMatch(compraAberta.erro ?? "", /Mercado está fechado/);
    ok("Mercado: fechado recusa a compra da jogadora; aberto, não");

    // ── Gerenciar: só quem narra ──
    assert.equal((await arquivarCampanhaAction(campaignId, true)).ok, false);
    assert.equal((await excluirCampanhaAction(campaignId, campanha.name)).ok, false);
    assert.equal((await passarNarracaoAction(campaignId, jogadora.userId)).ok, false);
    ok("jogadora não arquiva, não exclui e não toma a narração");

    // ── Passar a narração ──
    como(narradora);
    const paraFora = await passarNarracaoAction(campaignId, randomUUID());
    assert.equal(paraFora.ok, false);
    assert.match(paraFora.erro ?? "", /não participa da campanha/);
    const passou = await passarNarracaoAction(campaignId, jogadora.userId);
    assert.equal(passou.ok, true, passou.erro);
    assert.equal((await getCampaign(campaignId))?.owner_id, jogadora.userId);
    const antiga = await resolveCampaignAccess(campaignId);
    assert.equal(antiga.kind === "ok" && antiga.role, "player");
    assert.equal((await definirAjustesAction(campaignId, { medir: true })).ok, false);
    como(jogadora);
    const nova = await resolveCampaignAccess(campaignId);
    assert.equal(nova.kind === "ok" && nova.role, "narrator");
    assert.equal((await definirAjustesAction(campaignId, { medir: true })).ok, true);
    ok("passar a narração: recusa quem é de fora; quem assume narra, quem narrava segue como jogadora");

    // ── Arquivar e excluir (agora quem narra é a segunda conta) ──
    assert.equal((await arquivarCampanhaAction(campaignId, true)).ok, true);
    assert.ok((await getCampaign(campaignId))?.archived_at);
    assert.equal((await arquivarCampanhaAction(campaignId, false)).ok, true);
    assert.equal((await getCampaign(campaignId))?.archived_at ?? null, null);
    ok("arquivar e restaurar");

    assert.equal((await excluirCampanhaAction(campaignId, "outro nome")).ok, false);
    assert.ok(await getCampaign(campaignId));
    const excluida = await excluirCampanhaAction(campaignId, campanha.name);
    assert.equal(excluida.ok, true, excluida.erro);
    const resto = await admin.from("campaigns").select("id").eq("id", campaignId);
    assert.equal(resto.data?.length, 0);
    const solto = await admin.from("characters").select("id, campaign_id").eq("id", criado.dados!.id);
    assert.equal(solto.data?.[0]?.campaign_id ?? null, null);
    ok("excluir: nome errado não apaga; nome certo apaga, e o personagem fica sem campanha");
    campaignId = null;

    console.log(`\n${feitos} verificações passaram.`);
  } finally {
    usarSessao(null);
    if (campaignId) await admin.from("campaigns").delete().eq("id", campaignId);
    await admin.from("characters").delete().in("owner_id", [narradora.userId, jogadora.userId]);
    await admin.auth.admin.deleteUser(narradora.userId);
    await admin.auth.admin.deleteUser(jogadora.userId);
  }
}

main().catch((e) => { console.error("\nFALHOU:", e instanceof Error ? e.message : e); process.exit(1); });
