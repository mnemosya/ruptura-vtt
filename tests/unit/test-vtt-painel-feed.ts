/**
 * Testes PUROS do FEED do painel — allowlist, projeção, correlação de
 * workflow, agrupamento de mensagens, rótulo de visibilidade e eventos
 * semânticos de combate.
 *
 * É o par determinístico de `tests/e2e/check-vtt-painel.ts`: aqui se
 * prova a REGRA (o que entra no feed, com que forma), lá se prova que a
 * regra chegou à tela.
 *
 * Uso: npx tsx tests/unit/test-vtt-painel-feed.ts
 */

import { escreverComando, lerComandoRolagem } from "../../src/features/vtt/painel/feed/comandoRolagem";
import { lerComandoPericia } from "../../src/features/vtt/painel/feed/comandoPericia";
import { lerComandoConteudo } from "../../src/features/vtt/painel/feed/comandoConteudo";
import { completarIdentidadeComando } from "../../src/features/vtt/painel/feed/identidadeComando";
import { etapaPendente } from "../../src/features/vtt/painel/feed/etapasComando";
import { lerComandoSobrecarga } from "../../src/features/vtt/painel/feed/comandoSobrecarga";
import { ABAS_COMANDO_FICHA, lerComandoFicha } from "../../src/features/vtt/painel/feed/comandoFicha";
import {
  EXCLUIDOS_DO_FEED,
  PROJETORES,
  acentoDoCartao,
  classificacaoVisivelDaRolagem,
  ehContinuacao,
  projetarEntrada,
  projetarFeed,
  rotuloVisibilidade,
  tipoNoFeed,
  type CartaoAtaque,
  type CartaoFeed,
  type CartaoMensagem,
  type CartaoResolucao,
  type CartaoRolagem,
} from "../../src/features/vtt/painel/feed/contratos";
import {
  diffTrilha,
  paraComparavel,
  payloadDoEvento,
  rotuloDaJanela,
} from "../../src/features/vtt/painel/feed/eventosCombate";
import type { TableLogEntry } from "../../src/lib/table";

let passou = 0;
let falhou = 0;
function ok(criterio: string, cond: boolean, detalhe: string) {
  if (cond) {
    passou++;
    console.log(`ok - ${criterio}: ${detalhe}`);
  } else {
    falhou++;
    console.error(`FALHA - ${criterio}: ${detalhe}`);
  }
}

{
  ok("FICHA1 (/f abre a visão principal)", lerComandoFicha("/f").tipo === "ok" && (lerComandoFicha("/f") as { aba: string }).aba === "personagem", "/f");
  const inventario = lerComandoFicha("/F INVENTARIO");
  ok("FICHA2 (nome da aba aceita maiúsculas e ausência de acento)", inventario.tipo === "ok" && inventario.aba === "mochila", JSON.stringify(inventario));
  ok("FICHA3 (todas as abas do Console estão disponíveis)", ABAS_COMANDO_FICHA.length === 9 && ABAS_COMANDO_FICHA.every((a) => lerComandoFicha(`/f ${a.label}`).tipo === "ok"), ABAS_COMANDO_FICHA.map((a) => a.label).join(", "));
  ok("FICHA4 (prefixo parcial pede escolha)", lerComandoFicha("/f mag").tipo === "parcial", "/f mag");
}

{
  const energia = lerComandoSobrecarga("/S ENERGIA");
  ok("S1 (/s executa Surto de Energia por nome curto)", energia.tipo === "ok" && energia.nome === "Surto de Energia" && energia.pontos === 1, JSON.stringify(energia));
  const completo = lerComandoSobrecarga("/s sobrecarga surto de proteção");
  ok("S2 (prefixo sobrecarga e acento são aceitos)", completo.tipo === "ok" && completo.nome === "Surto de Proteção", JSON.stringify(completo));
  const urgencia = lerComandoSobrecarga("/s urgencia 2");
  ok("S3 (Urgência aceita quantidade válida)", urgencia.tipo === "ok" && urgencia.pontos === 2, JSON.stringify(urgencia));
  ok("S4 (quantidade fora do custo é recusada)", lerComandoSobrecarga("/s urgencia 4").tipo === "erro", "4 Sobrecargas");
  ok("S5 (/s sobrecarga abre as opções)", lerComandoSobrecarga("/s sobrecarga").tipo === "parcial", "parcial");
}

{
  const acoes = [{ id: "combate:mirar", nome: "Mirar", detalhe: "Combate" }];
  const magias = [{ id: "cinetica_misseis", nome: "Mísseis Cinéticos", detalhe: "Cinética" }];
  const acao = lerComandoConteudo("/A MIRAR", acoes, magias);
  ok("F1 (/a resolve ação por nome)", acao.tipo === "ok" && acao.id === "combate:mirar", JSON.stringify(acao));
  const magia = lerComandoConteudo("/m misseis cineticos", acoes, magias);
  ok("F2 (/m aceita nome composto sem acento)", magia.tipo === "ok" && magia.id === "cinetica_misseis", JSON.stringify(magia));
  ok("F3 (família incompleta aguarda escolha)", lerComandoConteudo("/m mis", acoes, magias).tipo === "parcial", "parcial");
  ok("F4 (outras barras continuam texto)", lerComandoConteudo("/me olha", acoes, magias).tipo === "texto", "texto");
  const forma = lerComandoConteudo("/a Mirar percepção", acoes, magias);
  ok("F5 (ação conserva complemento para execução direta)", forma.tipo === "ok" && forma.argumento === "percepcao", JSON.stringify(forma));
  const custo = lerComandoConteudo("/M MÍSSEIS CINÉTICOS mana 3", acoes, magias);
  ok("F6 (magia conserva escolha de custo)", custo.tipo === "ok" && custo.argumento === "mana 3", JSON.stringify(custo));

  const acaoAntiga = completarIdentidadeComando({ id: "trama:extrair_dados", nome: "Extrair dados", detalhe: "Comandos" }, "a");
  ok("F7 (ação antiga recupera ícone e custos do catálogo)", acaoAntiga.identidade?.familia === "a" && acaoAntiga.identidade.slug === "extrair_dados" && acaoAntiga.identidade.grupo === "comando" && acaoAntiga.custo?.pa === "2 PA" && acaoAntiga.custo.extra === "2 RAM", JSON.stringify(acaoAntiga));
  const magiaAntiga = completarIdentidadeComando({ id: "biotica_corpo_feral", nome: "Corpo Feral", detalhe: "Biótica · nível 3" }, "m");
  ok("F8 (magia antiga recupera vertente, PA e Mana)", magiaAntiga.identidade?.familia === "m" && magiaAntiga.identidade.vertente === "biotica" && magiaAntiga.custo?.pa === "2 PA" && magiaAntiga.custo.mana === "5 Mana", JSON.stringify(magiaAntiga));
  const rajada = completarIdentidadeComando({ id: "energetica_rajada_elemental", nome: "Rajada Elemental", detalhe: "Energética · nível 2" }, "m");
  const manifestacao = etapaPendente(rajada, "");
  ok("F9 (nome completo da magia já mostra a manifestação obrigatória)", manifestacao?.etapa.rotulo === "ESCOLHA MANIFESTAÇÃO" && manifestacao.etapa.opcoes.some((o) => o.codigo === "manifestacao=ignea"), JSON.stringify(manifestacao));
  ok("F10 (a magia só fica completa após escolher manifestação)", etapaPendente(rajada, "manifestacao=gelida") === null, "manifestacao=gelida");
  const ninho = completarIdentidadeComando({ id: "biotica_ninho", nome: "Ninho", detalhe: "Biótica" }, "m");
  const primeira = etapaPendente(ninho, "");
  const segunda = primeira?.etapa.opcoes[0] ? etapaPendente(ninho, primeira.etapa.opcoes[0].codigo) : null;
  ok("F11 (magia com duas escolhas avança para a próxima)", primeira?.etapa.rotulo === "ESCOLHA TAMANHO" && segunda?.etapa.rotulo === "ESCOLHA FORMA", JSON.stringify([primeira?.etapa.rotulo, segunda?.etapa.rotulo]));
}

{
  const catalogo = [{ id: "percepcao", nome: "Percepção" }, { id: "luta", nome: "Luta" }];
  const ler = (s: string) => lerComandoPericia(s, catalogo);
  const base = ler("/P PERCEPÇÃO +1 cd 11");
  ok("P1 (acento, caixa, modificador e CD)", base.tipo === "ok" && base.comando.periciaId === "percepcao" && base.comando.modificador === 1 && base.comando.cd === 11, JSON.stringify(base));
  const ordem = ler("/p percepcao cd11 ânimo -2");
  ok("P2 (ordem livre e ânimo sem perder o ID)", ordem.tipo === "ok" && ordem.comando.atributoId === "animo" && ordem.comando.modificador === -2 && ordem.comando.cd === 11, JSON.stringify(ordem));
  const simples = ler("/p percepcao");
  ok("P3 (padrões do teste aberto)", simples.tipo === "ok" && simples.comando.atributoId === null && simples.comando.modificador === 0 && simples.comando.cd === null, JSON.stringify(simples));
  ok("P4 (argumento inválido não vira rolagem)", ler("/p percepcao cd onze").tipo === "erro" && ler("/p percepcao +1 -2").tipo === "erro", "erros");
  const cdLivre = ler("/p percepcao cd 137");
  ok("P4b (CD escolhida livremente)", cdLivre.tipo === "ok" && cdLivre.comando.cd === 137, JSON.stringify(cdLivre));
  ok("P5 (prefixo parcial não vira mensagem)", ler("/p perc").tipo === "parcial", ler("/p perc").tipo);
  ok("P5b (forma direta antiga orienta a nova sintaxe)", ler("/percepcao").tipo === "erro", ler("/percepcao").tipo);
  ok("P6 (outro comando mantém caminho do chat)", ler("/me olha").tipo === "texto", ler("/me olha").tipo);
}

let seq = 0;
function log(tipo: string, payload: Record<string, unknown>, extra: Partial<TableLogEntry> = {}): TableLogEntry {
  seq += 1;
  return {
    id: extra.id ?? `log-${seq}`,
    campaign_id: "camp",
    character_id: extra.character_id ?? null,
    type: tipo,
    visibility: extra.visibility ?? "public",
    payload,
    created_at: extra.created_at ?? new Date(Date.UTC(2026, 1, 1, 10, 0, seq)).toISOString(),
    created_by_user_id: extra.created_by_user_id ?? "u1",
  };
}

{
  const uso = { characterNome: "Lia", nome: "Aterramento", alvo: "Ravi", formula: "1d6 + 2 PE", custoPa: 2 };
  const pendente = projetarEntrada(log("class_ability_used", uso, { character_id: "lia" }));
  ok("H1 (habilidade sem cura confirmada)", pendente?.kind === "habilidade" && pendente.resultado === null &&
    pendente.alvo === "Ravi" && pendente.custoPa === 2 && acentoDoCartao(pendente) === "neutro", JSON.stringify(pendente));
  const resultado = { valor: 5, rotulo: "PE recuperados", antes: 3, depois: 8 };
  const confirmado = projetarEntrada(log("class_ability_used", { ...uso, resultado, dado: 3, faces: 6, bonus: 2 }));
  ok("H2 (resultado em destaque usa os valores do log)", confirmado?.kind === "habilidade" &&
    confirmado.resultado?.valor === 5 && confirmado.resultado.antes === 3 && confirmado.resultado.depois === 8 &&
    confirmado.dado?.valor === 3 && confirmado.dado.faces === 6 && confirmado.dado.bonus === 2 &&
    acentoDoCartao(confirmado) === "ok", JSON.stringify(confirmado));
  ok("H3 (habilidade sem nome é ignorada)", projetarEntrada(log("class_ability_used", {})) === null, "payload sem nome");
  const dadoInvalido = projetarEntrada(log("class_ability_used", { ...uso, resultado, dado: 7, faces: 6 }));
  ok("H4 (dado fora da faixa não aparece)", dadoInvalido?.kind === "habilidade" && dadoInvalido.dado === null, JSON.stringify(dadoInvalido));
}

// ═════════════════ ALLOWLIST ═════════════════

{
  const tiposTecnicos = Object.keys(EXCLUIDOS_DO_FEED);
  const vazados = tiposTecnicos.filter((t) => tipoNoFeed(t));
  ok(
    "A1 (nenhum tipo tecnicamente excluído tem projetor — o log não vaza para a conversa)",
    vazados.length === 0,
    vazados.length === 0 ? `${tiposTecnicos.length} tipos excluídos, nenhum projetado` : `VAZOU: ${vazados.join(", ")}`,
  );
}
{
  const criticos = [
    "character_state_change",
    "character_evolution",
    "inventory_transfer",
    "ammunition",
    "action_used",
    "defense_reaction_used",
  ];
  const projetados = criticos.filter((t) => projetarEntrada(log(t, { characterNome: "X" })) !== null);
  ok("A2 (os eventos técnicos citados na spec não aparecem)", projetados.length === 0, projetados.join(", ") || "nenhum aparece");
}
ok(
  "A3 (tipo DESCONHECIDO não vira card genérico — simplesmente não aparece)",
  projetarEntrada(log("tipo_inventado_amanha", { alvo: "Corvo", dano: 3 })) === null,
  "null",
);
{
  const esperados = ["chat", "rolagem_pericia", "attack_resolved", "spell_cast", "condition_applied", "round_ended", "compendio_compartilhado"];
  const faltando = esperados.filter((t) => !tipoNoFeed(t));
  ok("A4 (os tipos de conversa e de mecânica ESTÃO na allowlist)", faltando.length === 0, faltando.join(", ") || `${Object.keys(PROJETORES).length} projetores`);
}

// ═════════════════ MENSAGENS ═════════════════

{
  const c = projetarEntrada(log("chat", { text: "oi", autorNome: "Siv", autorTipo: "personagem" })) as CartaoMensagem;
  ok("M1 (mensagem projeta autoria e texto)", c.kind === "mensagem" && c.texto === "oi" && c.autoria.nome === "Siv", JSON.stringify({ k: c.kind, t: c.texto }));
  const n = projetarEntrada(log("chat", { text: "a névoa desce", autorNome: "Narrador", estilo: "narracao" })) as CartaoMensagem;
  ok("M2 (narração é um ESTILO da mensagem, não um tipo à parte)", n.estilo === "narracao" && acentoDoCartao(n) === "am", `${n.estilo}/${acentoDoCartao(n)}`);
}
{
  const base = { text: "a", autorNome: "Siv", autorTipo: "personagem" };
  const t0 = new Date(Date.UTC(2026, 1, 1, 10, 0, 0)).toISOString();
  const t1 = new Date(Date.UTC(2026, 1, 1, 10, 0, 30)).toISOString();
  const t9 = new Date(Date.UTC(2026, 1, 1, 10, 30, 0)).toISOString();
  const a = projetarEntrada(log("chat", base, { id: "a", created_at: t0, character_id: "p1" })) as CartaoMensagem;
  const b = projetarEntrada(log("chat", base, { id: "b", created_at: t1, character_id: "p1" })) as CartaoMensagem;
  const longe = projetarEntrada(log("chat", base, { id: "c", created_at: t9, character_id: "p1" })) as CartaoMensagem;
  const outroAutor = projetarEntrada(log("chat", { ...base, autorNome: "Mara" }, { id: "d", created_at: t1, character_id: "p2" })) as CartaoMensagem;
  const privada = projetarEntrada(log("chat", base, { id: "e", created_at: t1, character_id: "p1", visibility: "gm" })) as CartaoMensagem;
  ok("M3 (mensagens seguidas do mesmo autor compartilham cabeçalho)", ehContinuacao(b, a), "true");
  ok("M4 (intervalo longo quebra a continuação)", !ehContinuacao(longe, b), "false");
  ok("M5 (autor diferente NUNCA colapsa)", !ehContinuacao(outroAutor, a), "false");
  ok("M6 (visibilidade diferente NUNCA colapsa — privacidade não pode ficar ambígua)", !ehContinuacao(privada, a), "false");
}
{
  // A CORREÇÃO do rótulo errado: `private` é autor + narrador.
  ok(
    "M7 (`private` é 'Somente Narrador' para o jogador — nunca 'Só eu')",
    rotuloVisibilidade("private", "player") === "Somente Narrador" &&
      rotuloVisibilidade("private", "narrator") === "Reservada" &&
      rotuloVisibilidade("gm", "player") === "Narrador" &&
      rotuloVisibilidade("public", "player") === null,
    `${rotuloVisibilidade("private", "player")} / ${rotuloVisibilidade("private", "narrator")}`,
  );
}

// ═════════════════ ROLAGEM ═════════════════

{
  const c = projetarEntrada(
    log("rolagem_pericia", {
      characterNome: "Mara Venn",
      atributo: "Mente",
      atributoValor: 6,
      pericia: "Percepção",
      periciaValor: 3,
      modificador: 0,
      dificuldade: 10,
      total: 8,
      sucesso: false,
      dados: [7, 3, 6],
    }),
  ) as CartaoRolagem;
  const rotulos = c.modulos.map((m) => m.rotulo).join(",");
  ok(
    "R1 (rolagem vira MÓDULOS: atributo, perícia, modificador e dificuldade)",
    c.kind === "rolagem" && rotulos === "Mente,Percepção,MOD,ND" && c.total === 8,
    rotulos,
  );
  ok("R2 (falha usa acento vermelho)", acentoDoCartao(c) === "perigo", acentoDoCartao(c));
  // O sucesso da rolagem LIVRE é ciano, não verde: verde é o topo
  // (crítico), e uma soma contra CD não tem crítico — a mesma regra que
  // `FaixaSoma` aplica na faixa do mesmo card.
  {
    const ganhou = { ...c, sucesso: true } as typeof c;
    ok("R2b (sucesso da rolagem livre é ciano — verde fica pro crítico)", acentoDoCartao(ganhou) === "cy", acentoDoCartao(ganhou));
  }
  ok("R3 (dados individuais ficam disponíveis para o bloco recolhível)", c.dados.length === 3 && c.maior === 7, JSON.stringify(c.dados));
  ok("R4 (o tipo do teste sai do que o payload de fato tem)", c.tipoTeste === "TESTE DE PERÍCIA", c.tipoTeste);

  // Bandeja de dados livre em modo SOMAR: nenhum dado "venceu" os
  // outros — todos entram na soma —, então nenhum pode sair destacado
  // no card. `rolagem_pericia`/expressão sem `modo` continuam
  // destacando o maior (R3 acima já cobre isso).
  const somando = projetarEntrada(
    log("rolagem_expressao", { expressao: "3d8", dados: [7, 3, 6], modificador: 0, modo: "sum", total: 16 }),
  ) as CartaoRolagem;
  ok("R3b (modo somar não destaca nenhum dado — maior sai nulo)", somando.maior === null, `maior=${somando.maior}`);
  const maiorDado = projetarEntrada(
    log("rolagem_expressao", { expressao: "3d8", dados: [7, 3, 6], modificador: 0, modo: "high", total: 7 }),
  ) as CartaoRolagem;
  ok("R3c (modo maior continua destacando o dado que decidiu)", maiorDado.maior === 7, `maior=${maiorDado.maior}`);

  const semPericia = projetarEntrada(log("rolagem_pericia", { atributo: "Corpo", atributoValor: 5, total: 5 })) as CartaoRolagem;
  ok("R5 (sem perícia vira TESTE DE ATRIBUTO)", semPericia.tipoTeste === "TESTE DE ATRIBUTO", semPericia.tipoTeste);
  const aberta = projetarEntrada(log("rolagem_expressao", { expressao: "2d8", total: 9 })) as CartaoRolagem;
  ok("R6 (rolagem sem veredito não inventa sucesso/falha)", aberta.sucesso === null && acentoDoCartao(aberta) === "cy", `${aberta.sucesso}`);
}

// ═════════════════ ATAQUE E WORKFLOW ═════════════════

{
  const c = projetarEntrada(
    log("attack_resolved", {
      workflowId: "wf-1",
      armaNome: "Shortbow",
      atacanteNome: "Mara Venn",
      paGasto: 2,
      municaoGasta: 1,
      totalAtaque: 14,
      totalDefesa: 6,
      alvoNome: "Gravenight",
      alvoCharacterId: "p9",
      acertou: true,
      margem: 6,
      dano: 17,
      danoTipo: "perfurante",
    }),
  ) as CartaoAtaque;
  const custos = c.custos.map((m) => `${m.rotulo} ${m.valor}`).join(", ");
  ok(
    "T1 (PA e munição aparecem DENTRO do card do ataque — é por isso que não têm card próprio)",
    custos.includes("PA 2") && custos.includes("Munição 1"),
    custos,
  );
  ok(
    "T2 (ataque × defesa, dano e alvo, com estado de workflow)",
    c.totalAtaque === 14 && c.totalDefesa === 6 && c.dano === 17 && c.alvo === "Gravenight" && c.estado === "aguardando_aplicacao",
    c.estado,
  );
}
{
  // O card EVOLUI: a aplicação de dano compartilha o workflow e
  // SUBSTITUI a entrada anterior, em vez de empilhar uma linha nova.
  const ataque = log("attack_resolved", { workflowId: "wf-9", armaNome: "Shortbow", dano: 17, alvoCharacterId: "p9", acertou: true }, { id: "atq" });
  const aplicado = log(
    "attack_damage_applied",
    { workflowId: "wf-9", armaNome: "Shortbow", dano: 17, alvoCharacterId: "p9", acertou: true, pvAntes: 20, pvDepois: 3 },
    { id: "apl" },
  );
  const feed = projetarFeed([ataque, aplicado]);
  const ataques = feed.filter((c) => c.kind === "ataque") as CartaoAtaque[];
  ok(
    "T3 (aplicar dano EVOLUI o mesmo card — uma entrada só, no estado resolvido)",
    feed.length === 1 && ataques.length === 1 && ataques[0].estado === "resolvido" && ataques[0].pvDepois === 3,
    `cards=${feed.length}, estado=${ataques[0]?.estado}`,
  );
  ok("T4 (o card resolvido carrega PV anterior → PV atual)", ataques[0].pvAntes === 20 && ataques[0].pvDepois === 3, `${ataques[0].pvAntes} → ${ataques[0].pvDepois}`);
}
{
  const errou = projetarEntrada(log("attack_resolved", { workflowId: "w", acertou: false, totalAtaque: 4, totalDefesa: 9 })) as CartaoAtaque;
  ok("T5 (ataque que errou não fica em 'aguardando dano')", errou.estado === "errou", errou.estado);
}

// ── Dano que entra sozinho: vez, dispensa, marca e Desfazer ──
{
  const wf = { workflowId: "wf-d", source: "vtt_ataque_contestado", acertou: true, danoDireto: true, dano: 5, totalDefesa: 7, alvoCharacterId: "p9" };
  const vez = (ataqueLogId: string) => log("attack_damage_waiting", { workflowId: "wf-d", ataqueLogId, vez: { characterId: "p9", nome: "Natsu", papel: "alvo", ehPn: false } });
  const rolado = log("attack_resolved", wf, { id: "d1" });
  const um = (...l: Parameters<typeof projetarFeed>[0][number][]) => { const f = projetarFeed(l); return f.length === 1 ? f[0] as CartaoAtaque : null; };
  const esperando = um(rolado, vez("d1"));
  ok("T6 (a vez aparece no card do ataque, sem criar outro)", esperando?.vez?.nome === "Natsu" && esperando.id === "d1", JSON.stringify(esperando?.vez));
  const revisto = um(rolado, vez("d1"), log("attack_resolved", { ...wf, dano: 8 }, { id: "d2" }));
  ok("T7 (habilidade usada: a vez antiga deixa de valer)", revisto?.vez === null && revisto.dano === 8, JSON.stringify(revisto?.vez));
  const dispensou = um(rolado, vez("d1"), log("attack_ability_declined", { workflowId: "wf-d", ataqueLogId: "d1" }));
  ok("T8 (\"Não usar\" libera o dano)", dispensou?.vez === null && dispensou.dispensas === 1, String(dispensou?.dispensas));
  const aplicado = log("attack_damage_applied", { ...wf, danoAplicado: true, pvAntes: 18, pvDepois: 13 }, { id: "d3" });
  const foto = log("attack_damage_snapshot", { workflowId: "wf-d" });
  const efeito = log("attack_class_effect", { workflowId: "wf-d", efeito: { id: "marcar_ponto_fraco", nome: "Marcar Ponto Fraco", autor: "Siv", detalhe: "Região marcada até o fim da cena" } });
  const marcado = um(rolado, aplicado, foto, efeito);
  ok("T9 (marca depois do dano entra no card; o narrador pode desfazer)", marcado?.estado === "resolvido" && marcado.podeDesfazer && marcado.efeitosClasse?.length === 1, String(marcado?.efeitosClasse?.length));
  ok("T9b (gravar o dano troca a origem, mas o card continua sendo da mesa)", um(rolado, log("attack_damage_applied", { ...wf, danoAplicado: true, source: "vtt_painel_combate" }))?.contestado === true, "");
  const autor = um(rolado, log("attack_damage_applied", { ...wf, danoAplicado: true, atacanteNome: "Siv", characterNome: "Natsu" }))?.autoria.nome;
  ok("T9c (o card resolvido continua sendo de quem atacou)", autor === "Siv", String(autor));
  const desfeito = log("attack_damage_undone", { workflowId: "wf-d", desfeito: true });
  ok("T10 (desfazer e aplicar de novo)", um(rolado, aplicado, foto, desfeito)?.desfeito === true &&
    um(rolado, aplicado, foto, desfeito, log("attack_damage_undone", { workflowId: "wf-d", desfeito: false }))?.desfeito === false, "");
  const contaDe = (extra: object) => um(log("attack_damage_applied", { ...wf, troca: true, danoAplicado: true, tipoDano: "fisico", subtipoDano: "perfurante", alvoOriginal: { tokenId: "t", nome: "V", pn: true }, ...extra }))?.contaDoDano;
  ok("T9f (a conta do dano vai para o card: o rolado, a armadura e se é de um PN)", JSON.stringify(contaDe({ dano: 6, danoBruto: 9, mitigado: 3 })) === JSON.stringify({ partes: [{ valor: 9, tipo: "perfurante" }], rolado: 9, mitigado: 3, doPn: true }), JSON.stringify(contaDe({ dano: 6, danoBruto: 9, mitigado: 3 })));
  const voltou = um(rolado, aplicado, foto, desfeito, log("attack_defended", { ...wf, workflowId: "wf-e", voltouDe: "wf-d", dano: undefined }, { id: "d9" }));
  ok("T10b (o ataque voltou para antes do dano: o mesmo card, sem dano e sem Desfazer)", voltou?.id === "d9" && !voltou.desfeito && !voltou.podeDesfazer && voltou.dano === null, JSON.stringify([voltou?.dano, voltou?.podeDesfazer]));
  ok("T10c (e o dano novo cai nele)", um(rolado, aplicado, foto, desfeito, log("attack_defended", { ...wf, workflowId: "wf-e", voltouDe: "wf-d", dano: undefined }), log("attack_resolved", { ...wf, workflowId: "wf-e", voltouDe: "wf-d", dano: 2 }))?.dano === 2, "");
  const conta = (extra: object) => um(log("attack_resolved", { ...wf, ...extra }))?.modulosAtaque.map((m) => `${m.rotulo} ${m.valor}`).join(", ");
  const antiga = conta({ dadosAtaque: [4], modificadorAtaque: 0, totalAtaque: 7 });
  ok("T9d (a conta fecha com o total, mesmo em ataque antigo)", antiga === "dado 4, atributo e perícia +3", String(antiga));
  const nova = conta({ dadosAtaque: [4], parcelasAtaque: [{ nome: "Corpo", valor: 1 }, { nome: "Balística", valor: 3 }], modificadorAtaque: -1, totalAtaque: 7 });
  ok("T9e (cada parcela com o próprio nome)", nova === "dado 4, Corpo +1, Balística +3, mod -1", String(nova));
  const semFicha = um(log("attack_resolved", { ...wf, danoDireto: undefined, alvoCharacterId: null }));
  ok("T11 (alvo sem ficha não fica preso em aguardando aplicação)", semFicha?.estado === "resolvido", String(semFicha?.estado));
}

// ═════════════════ MAGIA ═════════════════

{
  const c = projetarEntrada(
    log("spell_cast", { spellNome: "Compressão", characterNome: "Siv", vertente: "Cognitivo", nivel: 2, paGasto: 3, manaGasta: 2, exigeAtaque: true }),
  );
  const m = c as Extract<CartaoFeed, { kind: "magia" }>;
  ok(
    "G1 (conjurar NÃO rola ataque nem dano — o card nasce aguardando ataque)",
    m.kind === "magia" && m.estado === "aguardando_ataque" && m.exigeAtaque,
    m.estado,
  );
  const custos = m.custos.map((x) => `${x.rotulo} ${x.valor}`).join(", ");
  ok("G2 (PA e Mana consumidos aparecem como módulos)", custos.includes("PA 3") && custos.includes("Mana 2"), custos);
  ok("G3 (magia usa acento violeta)", acentoDoCartao(m) === "mana", acentoDoCartao(m));

  const manual = projetarEntrada(log("spell_cast", { spellNome: "X", resolucaoManual: "Sem fórmula de dano publicada." })) as Extract<CartaoFeed, { kind: "magia" }>;
  ok(
    "G4 (sem estrutura suficiente, o card assume RESOLUÇÃO MANUAL em vez de inventar regra)",
    manual.estado === "manual" && manual.motivoManual !== null,
    manual.motivoManual ?? "",
  );
}

// ═════════════════ EFEITOS E RESOLUÇÃO ═════════════════

{
  const aplicado = projetarEntrada(log("condition_applied", { condicaoNome: "Sangrando", characterNome: "Corvo", duracao: "2 rodadas" }));
  const removido = projetarEntrada(log("condition_removed", { condicaoNome: "Sangrando", characterNome: "Corvo" }));
  const dano = projetarEntrada(log("condition_end_round_damage", { condicaoNome: "Sangrando", characterNome: "Corvo", dano: 3 }));
  const e1 = aplicado as Extract<CartaoFeed, { kind: "efeito" }>;
  const e2 = removido as Extract<CartaoFeed, { kind: "efeito" }>;
  const e3 = dano as Extract<CartaoFeed, { kind: "efeito" }>;
  ok(
    "E1 (aplicado/removido/dano são AÇÕES do mesmo card de efeito)",
    e1.acao === "aplicado" && e2.acao === "removido" && e3.acao === "dano",
    `${e1.acao}/${e2.acao}/${e3.acao}`,
  );
  ok("E2 (dano de efeito sai em vermelho e com delta)", acentoDoCartao(e3) === "perigo" && e3.delta?.valor === "−3", JSON.stringify(e3.delta));
  ok("E3 (efeito encerrado é neutro, nunca vermelho de alarme)", acentoDoCartao(e2) === "neutro", acentoDoCartao(e2));
}
{
  const c = projetarEntrada(
    log("round_end_processed", {
      newRound: 3,
      linhas: [
        { ator: "Corvo", efeito: "Sangrando", resultado: "−3 PV", restante: "1" },
        { ator: "Siv", efeito: "Compressão", restante: "Expired", encerrado: true },
      ],
    }),
  ) as CartaoResolucao;
  ok(
    "E4 (fim de rodada vira UM card-resumo com tabela, não dez linhas soltas)",
    c.kind === "resolucao" && c.linhas.length === 2 && c.linhas[1].encerrado,
    `${c.titulo} · ${c.linhas.length} linha(s)`,
  );
}

// ═════════════════ LEITURA DE TESTE ═════════════════

// O Chat mostra a MESMA leitura que a ferramenta de rolar dados e o
// Console — mas só quando a rolagem É um teste. Na bandeja livre não
// existe maior dado nem classificação, e a faixa de teste diria
// "maior 7 · sem perícia" sobre uma soma.
{
  const base = { regra: "1d10", atributo: "Mente", atributoValor: 3, pericia: "Furtividade", periciaValor: 2, cd: 12 };
  const ajuste = { id: "ajustar", nome: "Ajustar", autor: "Lia", detalhe: "+1 no resultado" };
  const brecha = { id: "brecha_margem", nome: "Brecha", autor: "Bia", detalhe: "+2 na margem" };
  const sucesso = projetarEntrada(log("rolagem_pericia", {
    ...base, dadoEscolhido: 8, dados: [8], modificador: 1, total: 14, margem: 4, bonusMargemClasse: 2,
    classificacaoMargem: "sucesso_padrao", sucesso: true, efeitosClasse: [brecha, ajuste],
  })) as CartaoRolagem;
  const efeitos = sucesso.efeitosClasse?.map((efeito) => efeito.detalhe);
  ok("H5 (efeitos em sequência mostram o valor antes e depois de cada habilidade)",
    sucesso.total === 14 && sucesso.teste?.margem === 4 && efeitos?.[0] === "Margem +1 → +3 (+2)" &&
    efeitos[1] === "Total 13 → 14 (+1)", JSON.stringify(efeitos));

  const falha = projetarEntrada(log("rolagem_pericia", {
    ...base, dadoEscolhido: 3, dados: [3], total: 8, margem: -4, classificacaoMargem: "falha_padrao", sucesso: false,
    efeitosClasse: [{ id: "conter", nome: "Conter a Consequência", autor: "Lia", detalhe: "Consequência de falha limitada" }],
  })) as CartaoRolagem;
  ok("H6 (Conter destaca Falha limitada e guarda a margem original)",
    falha.total === 8 && falha.teste?.classificacao === "falha_padrao" &&
    falha.teste.margem === -4 && classificacaoVisivelDaRolagem(falha) === "falha_limitada" && acentoDoCartao(falha) === "am" &&
    falha.efeitosClasse?.[0]?.detalhe === "Consequência de falha padrão → limitada", JSON.stringify(falha.efeitosClasse));
  ok("H7 (Conter reduz a falha em uma faixa)",
    classificacaoVisivelDaRolagem(falha, "falha_critica") === "falha_padrao" &&
    classificacaoVisivelDaRolagem(falha, "falha_limitada") === "falha_limitada" &&
    classificacaoVisivelDaRolagem(falha, "sucesso_padrao") === "sucesso_padrao", "crítica → padrão");
}
{
  const teste = projetarEntrada(log("rolagem_pericia", {
    characterNome: "Mara Venn", atributo: "Corpo", atributoValor: 2, pericia: null, periciaValor: 0,
    modificador: 3, cd: 8, total: 10, dados: [6, 7], maiorDado: 7, classificacaoMargem: "sucesso_padrao",
  })) as CartaoRolagem;
  ok(
    "L1 (teste carrega a leitura da ferramenta: maior dado, perícia, mod, CD e classificação)",
    teste.teste != null && teste.teste.maiorDado === 7 && teste.teste.cd === 8 && teste.teste.classificacao === "sucesso_padrao",
    JSON.stringify(teste.teste),
  );
  // Log da regra em d10 (cap. 13): o atributo SOMA e vira parcela; o
  // log antigo em d8 (sem `regra`) continua lido com as faces dele.
  const d10 = projetarEntrada(log("rolagem_pericia", {
    characterNome: "Mara Venn", atributo: "Corpo", atributoValor: 2, pericia: "Luta", periciaValor: 1,
    modificador: 0, regra: "1d10", dados: [6], faces: 10, dadoEscolhido: 6, total: 9,
    oponenteResultado: 9, oponenteIniciou: "eu", empate: "eu", margem: 0, sucesso: true, classificacaoMargem: "sucesso_limitado",
  })) as CartaoRolagem;
  ok(
    "L1b (teste em d10 lê faces, atributo somado, oponente e empate)",
    d10.teste?.faces === 10 && d10.teste.atributo?.valor === 2 && d10.teste.oponente?.resultado === 9 && d10.teste.empate === "eu",
    JSON.stringify(d10.teste),
  );
  ok(
    "L1c (log antigo em d8 segue em d8, sem atributo somado)",
    teste.teste?.faces === 8 && teste.teste.atributo === null,
    JSON.stringify(teste.teste),
  );
  const livre = projetarEntrada(log("rolagem_expressao", { expressao: "3d8", dados: [7, 3, 6], modo: "sum", total: 16 })) as CartaoRolagem;
  ok("L2 (bandeja livre NÃO ganha leitura de teste — lá os dados são somados)", livre.teste === null, String(livre.teste));
  const antigo = projetarEntrada(log("rolagem_pericia", { atributo: "Corpo", atributoValor: 5, total: 5 })) as CartaoRolagem;
  ok("L3 (log antigo sem maiorDado cai no desenho de módulos em vez de inventar o dado que valeu)", antigo.teste === null, String(antigo.teste));

  // A ESPINHA do card segue a mesma régua da faixa — as duas pontas na
  // mesma cor, não em duas parecidas.
  const faixa = (c: string, sucesso: boolean) => projetarEntrada(log("rolagem_pericia", {
    atributo: "Corpo", atributoValor: 2, modificador: 0, cd: 8, total: 9, dados: [7], maiorDado: 7,
    sucesso, classificacaoMargem: c,
  })) as CartaoRolagem;
  const acentos = [
    ["sucesso_critico", "ok"], ["sucesso_padrao", "cy"], ["sucesso_limitado", "am"],
    // As duas LIMITADAS dividem o âmbar: são o mesmo degrau da régua,
    // e o que as separa é o ícone e a palavra.
    ["falha_limitada", "am"], ["falha", "perigo"], ["falha_critica", "perigo"],
  ] as const;
  const errados = acentos.filter(([k, esperado]) => acentoDoCartao(faixa(k, k.startsWith("sucesso"))) !== esperado);
  ok(
    "L4 (a espinha segue a CLASSIFICAÇÃO, não o booleano de sucesso — crítico verde, padrão ciano)",
    errados.length === 0,
    errados.length ? JSON.stringify(errados) : acentos.map(([k, a]) => `${k}=${a}`).join(" "),
  );
  const semCd = projetarEntrada(log("rolagem_pericia", { atributo: "Corpo", atributoValor: 2, modificador: 0, total: 2, dados: [2, 1], maiorDado: 2 })) as CartaoRolagem;
  ok("L5 (teste sem CD fica neutro, igual à faixa 'sem CD definida' — não verde de sucesso)", acentoDoCartao(semCd) === "neutro", acentoDoCartao(semCd));
}

// ═════════════════ ESTADOS DO PERSONAGEM ═════════════════

// Colapso, sobrecarga, descanso e Ruptura saíram do card genérico de
// efeito. Estes testes fixam o motivo: cada um lê campos que o
// projetor de efeito NÃO lia, e o descanso é a prova mais dura — o
// payload dele não tem uma única chave que `projetarEfeito` procure.
{
  const inicio = projetarEntrada(log("collapse_started", { characterNome: "Corvo", tipo: "pv", segmentos: 1 })) as Extract<CartaoFeed, { kind: "colapso" }>;
  const estavel = projetarEntrada(log("collapse_stabilized", { characterNome: "Corvo", tipo: "pv", segmentos: 2 })) as Extract<CartaoFeed, { kind: "colapso" }>;
  ok(
    "X1 (colapso tem card PRÓPRIO, com fase e segmento — não é mais 'efeito com dano')",
    inicio.kind === "colapso" && inicio.fase === "iniciado" && inicio.segmento === 1 && inicio.recurso === "PV",
    `${inicio.kind}/${inicio.fase}/${inicio.segmento}`,
  );
  ok(
    "X2 (estabilizar é ALÍVIO: o acento deixa de ser vermelho)",
    acentoDoCartao(inicio) === "perigo" && acentoDoCartao(estavel) === "ok",
    `${acentoDoCartao(inicio)} → ${acentoDoCartao(estavel)}`,
  );
}
{
  const s1 = projetarEntrada(log("overload_surge_used", { characterNome: "Siv", tipo: "Eco Sináptico", indice: 1, maxSurtos: 3, danoDado: "1d4", danoPsiquico: 3 })) as Extract<CartaoFeed, { kind: "sobrecarga" }>;
  const s3 = projetarEntrada(log("overload_surge_used", { characterNome: "Siv", indice: 3, maxSurtos: 3, rupturaPendente: true })) as Extract<CartaoFeed, { kind: "sobrecarga" }>;
  ok(
    "X3 (surto de sobrecarga carrega índice, máximo e o dano da regra)",
    s1.kind === "sobrecarga" && s1.indice === 1 && s1.maximo === 3 && s1.danoPsiquico === 3 && s1.danoDado === "1d4",
    `${s1.indice}/${s1.maximo} · ${s1.danoPsiquico} (${s1.danoDado})`,
  );
  ok("X4 (surto que abre Ruptura vira perigo, não violeta de rotina)", acentoDoCartao(s3) === "perigo", acentoDoCartao(s3));
}
{
  const d = projetarEntrada(log("rest_long", { characterNome: "Corvo", before: { pv: 5, pe: 1, mana: 6 }, after: { pv: 26, pe: 8, mana: 6 } })) as Extract<CartaoFeed, { kind: "descanso" }>;
  const rotulos = d.recursos.map((r) => `${r.rotulo} ${r.antes}→${r.depois}`).join(", ");
  ok(
    "X5 (descanso mostra antes → depois — o card genérico não lia NENHUMA chave deste payload)",
    d.kind === "descanso" && d.duracao === "longo" && d.recursos.length === 2,
    rotulos,
  );
  ok("X6 (recurso que não mudou fica de fora: card de recuperação não lista o que não voltou)", !rotulos.includes("Mana"), rotulos);
}
{
  const r = projetarEntrada(log("rupture_resolved", { characterNome: "Siv", ruptureLevel: 2, integrityBefore: 7, integrityAfter: 6, manaBonusApplied: 2 })) as Extract<CartaoFeed, { kind: "ruptura" }>;
  ok(
    "X7 (rupture_resolved era ÓRFÃO — sem projetor e sem motivo de exclusão; agora tem card)",
    r.kind === "ruptura" && r.nivel === 2 && r.integridadeAntes === 7 && r.bonusMana === 2,
    `nível ${r.nivel}, integridade ${r.integridadeAntes}→${r.integridadeDepois}`,
  );
}
{
  // A regra que `EXCLUIDOS_DO_FEED` já PROMETIA e ninguém cumpria: a
  // resolução não vira card, mas fecha o card da pendência.
  const abertura = log("rupture_choice_created", { characterNome: "Siv" }, { id: "p-a", character_id: "siv" });
  const fecho = log("rupture_choice_resolved", { characterNome: "Siv", marca: "Cicatriz Sináptica", traco: "Fala em ecos" }, { id: "p-b", character_id: "siv" });
  const feed = projetarFeed([abertura, fecho]);
  const pend = feed[0] as Extract<CartaoFeed, { kind: "pendencia" }>;
  ok(
    "X8 (a resolução ATUALIZA a pendência em vez de sumir — um card só, já resolvido)",
    feed.length === 1 && pend.resolvida && pend.resultado === "Cicatriz Sináptica · Fala em ecos",
    `${feed.length} card(s), resolvida=${pend.resolvida}, "${pend.resultado}"`,
  );
  const soAbertura = projetarFeed([abertura]);
  ok(
    "X9 (sem resolução a pendência continua aberta — nada de fechar sozinho)",
    (soAbertura[0] as Extract<CartaoFeed, { kind: "pendencia" }>).resolvida === false,
    "aberta",
  );
}
{
  // Uma CONDIÇÃO e um EFEITO TEMPORÁRIO respondem perguntas diferentes,
  // e a família é o que o card usa pra decidir qual delas mostrar.
  const cond = projetarEntrada(log("condition_applied", { condicaoNome: "Sangrando", characterNome: "Corvo", intensidade: 2, danoPorRodada: "1d8", cura: "Teste de Vigor CD 12" })) as Extract<CartaoFeed, { kind: "efeito" }>;
  const temp = projetarEntrada(log("temporary_effect_added", { efeitoNome: "Compressão", characterNome: "Siv", duracao: "2 rodadas" })) as Extract<CartaoFeed, { kind: "efeito" }>;
  ok(
    "X10 (condição carrega intensidade/dano/cura; efeito temporário carrega duração)",
    cond.familia === "condicao" && cond.intensidade === 2 && cond.cura !== null && temp.familia === "temporario" && temp.intensidade === null,
    `${cond.familia}(int ${cond.intensidade}) · ${temp.familia}(dur ${temp.duracao})`,
  );
}

// ═════════════════ COMBATE (vtt_turn_tracks) ═════════════════

{
  const exploracao = { modo: "exploracao", rodada: 1, janela: "rapidos", participantes: [] };
  const combate = { modo: "combate", rodada: 1, janela: "rapidos", participantes: [{ id: "a", nome: "Siv" }] };
  const r2 = { modo: "combate", rodada: 2, janela: "rapidos", participantes: [{ id: "a", nome: "Siv" }] };
  const lentos = { modo: "combate", rodada: 1, janela: "lentos", participantes: [{ id: "a", nome: "Siv" }] };
  const encerrou = { modo: "combate", rodada: 1, janela: "rapidos", participantes: [{ id: "a", nome: "Siv", encerrouEm: "t" }] };

  ok("C1 (entrar em combate emite UM evento de início)", diffTrilha(exploracao, combate).map((e) => e.evento).join() === "combate_iniciado", JSON.stringify(diffTrilha(exploracao, combate)));
  ok("C2 (sair do combate emite encerramento)", diffTrilha(combate, exploracao).map((e) => e.evento).join() === "combate_encerrado", "ok");
  ok("C3 (rodada nova emite avanço de rodada)", diffTrilha(combate, r2).map((e) => e.evento).join() === "rodada_avancou", "ok");
  ok("C4 (troca de janela emite mudança de janela)", diffTrilha(combate, lentos).map((e) => e.evento).join() === "janela_mudou", "ok");
  ok("C5 (turno encerrado sai por participante)", diffTrilha(combate, encerrou).map((e) => e.evento).join() === "turno_encerrado", "ok");
  ok("C6 (estado IGUAL não emite nada — o feed não enche de ruído a cada salvamento)", diffTrilha(combate, combate).length === 0, "0 eventos");
  ok("C7 (trilha irreconhecível não vira evento)", paraComparavel({ lixo: true }) === null && diffTrilha(null, null).length === 0, "null");
}
{
  const p = payloadDoEvento({ evento: "rodada_avancou", rodada: 3, janela: "rapidos" });
  ok(
    "C8 (payload é SEMÂNTICO — nada de estado bruto da trilha)",
    p.evento === "rodada_avancou" && p.rodada === 3 && p.janelaRotulo === "Turnos rápidos" && !("participantes" in p),
    JSON.stringify(p),
  );
  const cartao = projetarEntrada(log("combate_vtt", p));
  ok(
    "C9 (o evento de combate vira DIVISOR compacto, não card grande)",
    cartao?.kind === "divisor" && (cartao as Extract<CartaoFeed, { kind: "divisor" }>).texto.includes("RODADA 03"),
    (cartao as Extract<CartaoFeed, { kind: "divisor" }>)?.texto ?? "",
  );
  ok("C10 (rótulo de janela é humano)", rotuloDaJanela("lentos") === "Turnos lentos", rotuloDaJanela("lentos"));
}

// ═════════════════ PROJEÇÃO COMPLETA ═════════════════

{
  const entradas = [
    log("chat", { text: "oi", autorNome: "Siv" }),
    log("character_state_change", { characterNome: "Corvo", action: "damage", before: 20, after: 3 }),
    log("inventory_transfer", { itemName: "Balas" }),
    log("attack_resolved", { workflowId: "w1", armaNome: "Arco", dano: 5 }),
    log("action_used", { paGasto: 2 }),
    log("tipo_desconhecido", {}),
  ];
  const feed = projetarFeed(entradas);
  ok(
    "P1 (a projeção descarta o técnico e mantém o que é conversa/mecânica)",
    feed.length === 2 && feed[0].kind === "mensagem" && feed[1].kind === "ataque",
    `${feed.length} cards: ${feed.map((c) => c.kind).join(",")}`,
  );
}
{
  // Payload corrompido não pode derrubar o feed inteiro.
  const mau = { get text() { throw new Error("payload corrompido"); } } as unknown as Record<string, unknown>;
  const entradas = [log("chat", mau), log("chat", { text: "sobrevivi", autorNome: "Siv" })];
  const feed = projetarFeed(entradas);
  ok("P2 (payload corrompido some sozinho, sem derrubar o resto)", feed.length === 1, `${feed.length} card(s)`);
}

/* ── Atalho de rolagem no chat (`/r 1d8 + 2`) ──────────────────── */
{
  const t = (entrada: string) => lerComandoRolagem(entrada);

  const simples = t("/r 1d4");
  ok("R1 (/r 1d4)", simples.tipo === "ok" && escreverComando(simples.comando) === "1d4",
    simples.tipo === "ok" ? escreverComando(simples.comando) : simples.tipo);

  const comMod = t("/r 1d8 +2");
  ok("R2 (/r 1d8 +2)", comMod.tipo === "ok" && escreverComando(comMod.comando) === "1d8+2",
    comMod.tipo === "ok" ? escreverComando(comMod.comando) : JSON.stringify(comMod));

  const doisGrupos = t("/r 1d8 + 1d6");
  ok("R3 (/r 1d8 + 1d6)", doisGrupos.tipo === "ok" && escreverComando(doisGrupos.comando) === "1d8+1d6",
    doisGrupos.tipo === "ok" ? escreverComando(doisGrupos.comando) : JSON.stringify(doisGrupos));

  const negativo = t("/r 2d6-1");
  ok("R4 (modificador negativo, sem espaços)", negativo.tipo === "ok" && escreverComando(negativo.comando) === "2d6-1",
    negativo.tipo === "ok" ? escreverComando(negativo.comando) : JSON.stringify(negativo));

  const semQuantidade = t("/R d20");
  ok("R5 (quantidade omitida = 1, prefixo em maiúscula)", semQuantidade.tipo === "ok" && escreverComando(semQuantidade.comando) === "1d20",
    semQuantidade.tipo === "ok" ? escreverComando(semQuantidade.comando) : JSON.stringify(semQuantidade));

  const longo = t("/rolar 3d6");
  ok("R6 (forma longa /rolar)", longo.tipo === "ok" && escreverComando(longo.comando) === "3d6",
    longo.tipo === "ok" ? escreverComando(longo.comando) : JSON.stringify(longo));

  ok("R7 (texto comum não vira comando)", t("bom dia, mesa").tipo === "texto", t("bom dia, mesa").tipo);
  ok("R8 (outra barra não vira comando)", t("/me sai da sala").tipo === "texto", t("/me sai da sala").tipo);
  ok("R9 (/r sozinho pede o dado)", t("/r").tipo === "erro", t("/r").tipo);
  ok("R10 (dado que a mesa não tem)", t("/r 1d7").tipo === "erro", JSON.stringify(t("/r 1d7")));
  ok("R11 (só modificador, sem dado)", t("/r 5").tipo === "erro", JSON.stringify(t("/r 5")));
  ok("R12 (lixo no meio)", t("/r 1d8 + batata").tipo === "erro", JSON.stringify(t("/r 1d8 + batata")));
  ok("R13 (não dá pra subtrair dados)", t("/r 2d6 - 1d4").tipo === "erro", JSON.stringify(t("/r 2d6 - 1d4")));
  ok("R14 (teto de dados)", t("/r 21d6").tipo === "erro", JSON.stringify(t("/r 21d6")));
  ok("R15 (teto de modificador)", t("/r 1d6 + 21").tipo === "erro", JSON.stringify(t("/r 1d6 + 21")));

  const somaMods = t("/r 1d6 + 2 + 3");
  ok("R16 (modificadores somam)", somaMods.tipo === "ok" && somaMods.comando.modificador === 5,
    somaMods.tipo === "ok" ? String(somaMods.comando.modificador) : JSON.stringify(somaMods));

  const total = t("/r 2d6 + 1d4");
  ok("R17 (total de dados é a soma das quantidades)", total.tipo === "ok" && total.comando.total === 3,
    total.tipo === "ok" ? String(total.comando.total) : JSON.stringify(total));
}

// ── Sussurro (migration 20261213010000) ─────────────────────────
{
  const base: TableLogEntry = {
    id: "s1", campaign_id: "c", character_id: null, type: "chat", visibility: "private",
    payload: { text: "Cuidado com a porta.", autorNome: "Narrador", autorTipo: "narrador", destinatarioNome: "Bruno" },
    created_at: "2026-12-12T10:00:00Z", created_by_user_id: "u1", recipient_user_id: "u2",
  };
  const c = projetarEntrada(base);
  ok("SU1 (sussurro vira mensagem com destinatário)", c?.kind === "mensagem" && c.sussurro?.paraNome === "Bruno", JSON.stringify(c));
  const privada = projetarEntrada({ ...base, recipient_user_id: null });
  ok("SU2 (privada sem destinatário não é sussurro)", privada?.kind === "mensagem" && privada.sussurro === null, JSON.stringify(privada));
}

console.log(`\n${passou} ok, ${falhou} falha(s).`);
if (falhou > 0) process.exit(1);
