"use server";

/**
 * ROLAGEM DE VERDADE na mesa — a ponte que faltava entre a ferramenta
 * "Rolar Dados" do VTT e o sistema real de Ruptura.
 *
 * Antes desta ação, o rolador do VTT era uma maquete: cinco atributos
 * inventados ("Potência/Reflexos/Vigor/Intelecto/Presença"), seis
 * perícias fixas, e um resultado que morria no `useState` do
 * componente — nunca chegava ao `table_logs`, nunca aparecia no Chat,
 * nunca soube de que personagem se tratava.
 *
 * O QUE VEM DO SERVIDOR (nunca do browser):
 *   · quem pode rolar como qual personagem (mesma regra do Chat:
 *     narrador usa qualquer um da campanha, jogador só os que controla);
 *   · o NOME do personagem gravado no card;
 *   · o valor do ATRIBUTO e o da PERÍCIA — relidos de `characters`
 *     pela RLS a cada rolagem, então uma ficha adulterada no cliente
 *     não vira bônus;
 *   · a QUANTIDADE de dados (o teste rola UM d10, o Dado Normal);
 *   · a aritmética inteira e a faixa de margem (`resolverPericia`, a
 *     mesma função que o Console usa);
 *   · a visibilidade (`gm` só existe pro narrador).
 *
 * O QUE VEM DO CLIENTE, E POR QUÊ: as FACES dos dados. A simulação
 * física roda no browser (é ela que o jogador vê), e o produto exige
 * que o valor saia da face que ficou pra cima quando o corpo dorme —
 * nunca sorteado antes e "encenado" depois. Então a face é, por
 * construção, informação do cliente. O que dá pra checar, é checado:
 * é um só dado, inteiro de 1 a 10. Uma mesa que precise de dado inauditável tem
 * que rolar pelo Console (RNG no servidor), não por aqui.
 */

import { getCurrentUser } from "@/lib/auth/session";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import {
  getCharacterForCampaign,
  listCharactersForNarratorCampaign,
  listControlledCharacters,
} from "@/lib/character/storage";
import { normalizeCharacter } from "@/lib/character";
import type { AttributeDefinition, CharacterRulesPayload, SkillDefinition } from "@/lib/character";
import { getCharacterRules } from "@/lib/content";
import { FACES_DO_TESTE, ROTULO_MARGEM, resolverPericia } from "@/lib/dice";
import { addLog, listCampaignRoster } from "@/lib/table/storage";
import { TABLE_LOG_VISIBILITIES, type TableLogEntry, type TableLogVisibility } from "@/lib/table";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "./comum";
import { enderecosFixos } from "@/lib/vtt/imageService";
import { seguirSem } from "@/lib/logger";

/** Teto do modificador manual — protege o payload e a leitura do card; fora disso é recusado, nunca truncado em silêncio. */
const MODIFICADOR_MAX = 20;
/** Teto legado das rolagens livres; perícias aceitam qualquer CD inteira positiva. */
const CD_MAX = 99;
/** Teto de dados numa rolagem livre — o palco (e a leitura) não comportam mais que isso. */
const DADOS_LIVRES_MAX = 20;

export interface AtributoRolagem {
  id: string;
  nome: string;
  valor: number;
}

export interface PericiaRolagem {
  id: string;
  nome: string;
  valor: number;
  /** Atributo que a perícia usa por padrão — deixa o rolador pré-selecionar o par certo. */
  atributoPrimario: string;
  atributosAlternativos?: { atributo: string; contexto: string }[];
}

export interface FichaRolagem {
  characterId: string;
  nome: string;
  atributos: AtributoRolagem[];
  pericias: PericiaRolagem[];
  /** Magista rola também o Dado de Sobrecarga. */
  magista?: boolean;
}

export interface ContextoRolagem {
  /** Personagens que esta conta pode usar como identidade da rolagem. */
  /** Por quem a conta pode rolar — com o que o seletor precisa pra desenhar o cartão (rosto e cor do lado). */
  personagens: { id: string; nome: string; avatarUrl: string | null; tipo: "jogador" | "pn"; magista: boolean }[];
  /** Ficha do personagem pedido — `null` quando nenhum foi pedido ou o acesso não permite. */
  ficha: FichaRolagem | null;
  /** Narrador pode rolar escondido (`gm`); jogador, no máximo `private`. */
  ehNarrador: boolean;
}

/**
 * Nomes de exibição quando a campanha ainda não publicou
 * `regras_personagem`. Os IDs são os do modelo real
 * (`CharacterAttributes`), não uma invenção deste arquivo — o fallback
 * cobre a falta do CONTEÚDO, nunca a falta da regra.
 */
const ATRIBUTOS_PADRAO: { id: "corpo" | "mente" | "animo"; nome: string }[] = [
  { id: "corpo", nome: "Corpo" },
  { id: "mente", nome: "Mente" },
  { id: "animo", nome: "Ânimo" },
];

/**
 * `CharacterAttributes` é um objeto FECHADO (corpo/mente/animo) — ler
 * por chave dinâmica exige a ponte explícita, não um cast que finge
 * que ele tem índice de string.
 */
function valorDeAtributo(atributos: Record<"corpo" | "mente" | "animo", number>, id: string): number {
  if (id === "corpo" || id === "mente" || id === "animo") return atributos[id];
  return 0;
}

function montarFicha(
  characterId: string,
  nomeDoBanco: string,
  payload: unknown,
  regras: CharacterRulesPayload | null,
): FichaRolagem {
  const personagem = normalizeCharacter(payload);
  const defsAtributo: AttributeDefinition[] | undefined = regras?.atributos;
  const defsPericia: SkillDefinition[] | undefined = regras?.pericias;

  const atributos: AtributoRolagem[] = (defsAtributo && defsAtributo.length > 0
    ? defsAtributo.map((d) => ({ id: d.id, nome: d.nome }))
    : ATRIBUTOS_PADRAO
  ).map(({ id, nome }) => ({
    id,
    nome,
    valor: Math.max(0, Math.trunc(valorDeAtributo(personagem.atributos, id))),
  }));

  // Sem catálogo de perícias publicado, as perícias DA FICHA ainda
  // servem: o personagem tem os valores, só não temos nome bonito.
  const pericias: PericiaRolagem[] = (defsPericia && defsPericia.length > 0
    ? defsPericia.map((d) => ({ id: d.id, nome: d.nome, atributoPrimario: d.atributo_primario, atributosAlternativos: d.atributos_alternativos }))
    : Object.keys(personagem.pericias).map((id) => ({ id, nome: id, atributoPrimario: "", atributosAlternativos: [] as { atributo: string; contexto: string }[] }))
  ).map(({ id, nome, atributoPrimario, atributosAlternativos }) => ({
    id,
    nome,
    atributoPrimario,
    atributosAlternativos,
    valor: Math.max(0, Math.trunc(personagem.pericias[id] ?? 0)),
  }));

  return { characterId, nome: nomeDoBanco, atributos, pericias, magista: ehMagista(payload) };
}

/**
 * Contexto do rolador: identidades disponíveis e, se um personagem for
 * pedido, a ficha dele já reduzida ao que a rolagem precisa. Lido ao
 * abrir a ferramenta e a cada troca de personagem — nunca embutido no
 * primeiro render do VTT.
 */
export async function lerContextoRolagemAction(
  campaignId: string,
  characterId: string | null,
): Promise<ResultadoPainel<ContextoRolagem>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  const ehNarrador = v.acesso.role === "narrator";

  try {
    const [personagens, regrasDoc, personagemPedido] = await Promise.all([
      ehNarrador ? listCharactersForNarratorCampaign(campaignId) : listControlledCharacters(campaignId, { somenteEditar: true }),
      getCharacterRules().catch(seguirSem("rolagemPainel.getCharacterRules", null)),
      characterId ? getCharacterForCampaign(campaignId, characterId) : Promise.resolve(null),
    ]);
    const regras = (regrasDoc?.payload as CharacterRulesPayload | undefined) ?? null;
    const ativos = personagens.filter((p) => !p.archived_at);
    // Sem personagem pedido, a ficha é a do primeiro controlável — o
    // mesmo que o seletor mostra —, numa ida só ao servidor.
    const pedido = personagemPedido ?? (characterId ? null : ativos[0] ? await getCharacterForCampaign(campaignId, ativos[0].id).catch(seguirSem("rolagemPainel.getCharacterForCampaign", null)) : null);

    // Ninguém pra rolar: a conta rola como ela mesma, com tudo em 0 e
    // magista — a janela abre igual e o log sai no nome dela.
    if (ativos.length === 0) {
      const autoria = await autoriaDaConta(campaignId, ehNarrador);
      return {
        ok: true,
        dados: {
          personagens: [{ id: SEM_PERSONAGEM_ID, nome: autoria.nome, avatarUrl: null, tipo: "jogador", magista: true }],
          ficha: fichaZerada(autoria.nome, regras),
          ehNarrador,
        },
      };
    }
    // Avatares assinados em lote — a mesma via da aba Personagens.
    // Falhar aqui só tira o rosto do cartão, nunca a rolagem.
    const idsAvatar = ativos.map((p) => p.avatar_image_id ?? null).filter((id): id is string => !!id);
    const usuario = idsAvatar.length ? await getCurrentUser().catch(() => null) : null;
    const avatares = usuario ? await enderecosFixos(idsAvatar, usuario.id).catch(seguirSem("rolagemPainel.enderecosFixos", new Map<string, string>())) : new Map<string, string>();

    return {
      ok: true,
      dados: {
        personagens: ativos.map((p) => ({
          id: p.id,
          nome: p.name,
          avatarUrl: (p.avatar_image_id && avatares.get(p.avatar_image_id)) || null,
          tipo: p.payload?.metadados?.tipo_personagem === "pn" ? "pn" as const : "jogador" as const,
          // Magista = tem nível em alguma vertente ou alguma magia
          // aprendida; é quem rola também o Dado de Sobrecarga.
          magista: ehMagista(p.payload),
        })),
        ficha:
          pedido && !pedido.archived_at
            ? montarFicha(pedido.id, pedido.name, pedido.payload, regras)
            : null,
        ehNarrador,
      },
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao carregar o contexto da rolagem.") };
  }
}

/** Visibilidade revalidada: valor fora do enum vira pública; `gm` só pro narrador. */
function visibilidadeSegura(pedida: string, ehNarrador: boolean): TableLogVisibility {
  const valida = (TABLE_LOG_VISIBILITIES as readonly string[]).includes(pedida)
    ? (pedida as TableLogVisibility)
    : "public";
  return valida === "gm" && !ehNarrador ? "private" : valida;
}

function inteiroNaFaixa(v: unknown, min: number, max: number): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const n = Math.trunc(v);
  return n >= min && n <= max ? n : null;
}

/**
 * Identidade de quem rola sem personagem na mesa: uma ficha com tudo em
 * 0, magista. A autoria do log é a conta (ou "Narrador").
 */
const SEM_PERSONAGEM_ID = "";

/** Ficha de quem rola sem personagem: os nomes do catálogo, todo valor em 0. */
function fichaZerada(nome: string, regras: CharacterRulesPayload | null): FichaRolagem {
  const f = montarFicha(SEM_PERSONAGEM_ID, nome, {}, regras);
  return { ...f, magista: true, atributos: f.atributos.map((a) => ({ ...a, valor: 0 })), pericias: f.pericias.map((p) => ({ ...p, valor: 0 })) };
}

/** Autoria de uma rolagem sem personagem: "Narrador" ou o nome da conta no elenco. */
async function autoriaDaConta(campaignId: string, ehNarrador: boolean): Promise<{ nome: string; tipo: "narrador" | "jogador" }> {
  if (ehNarrador) return { nome: "Narrador", tipo: "narrador" };
  const usuario = await getCurrentUser();
  const roster = await listCampaignRoster(campaignId);
  return { nome: (usuario ? roster.find((r) => r.userId === usuario.id)?.displayName : null) ?? "Jogador", tipo: "jogador" };
}

export interface RegistrarRolagemPericiaParams {
  campaignId: string;
  /** `SEM_PERSONAGEM_ID` = rola sem personagem (ficha zerada). */
  characterId: string;
  atributoId: string;
  /** `null` = rolagem sem perícia (o sistema trata o bônus como 0). */
  periciaId: string | null;
  modificador: number;
  /** CD do teste. `null` = rolagem aberta, sem sucesso/falha. */
  cd: number | null;
  /**
   * Teste contestado: o resultado do oponente, informado pela mesa.
   * Tem precedência sobre a CD. `iniciou` decide o empate (cap. 13).
   */
  oponente?: { resultado: number; iniciou: "eu" | "oponente" } | null;
  /** Faces lidas da física, na ordem em que os corpos pararam. */
  dados: number[];
  /** A face do Dado de Sobrecarga (só magista). */
  dadoSobrecarga?: number | null;
  usarBrecha?: boolean;
  visibilidade: TableLogVisibility;
  /**
   * De onde veio a rolagem — o rótulo que o feed mostra e a etiqueta
   * que o log guarda.
   *
   * Existe porque esta ação deixou de ser só do rolador 3D: o Console
   * do Personagem rola pelas mesmas regras e precisa cair no MESMO
   * `table_logs`, com o mesmo formato, senão a mesa teria dois
   * vocabulários de rolagem. O padrão continua sendo o rolador, então
   * nenhuma chamada existente muda.
   */
  origem?: { rotulo: string; source: string };
  /**
   * O que a pessoa QUIS rolar, quando a perícia usada não é a
   * resposta: "Aparar" testa Luta, "Esquivar" testa Reflexos. Sem
   * isto o feed mostra "TESTE DE PERÍCIA · LUTA" — verdadeiro e
   * inútil, porque some justamente a ação que foi escolhida.
   */
  intencao?: { tipo: string; nome: string } | null;
}

const ORIGEM_PADRAO = { rotulo: "Mesa — Rolar Dados", source: "vtt_mesa_dados" } as const;

/**
 * Grava a rolagem de perícia. Tudo que dá pra reconferir é reconferido
 * aqui — só as faces vêm do cliente (ver o cabeçalho do arquivo).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ehMagista(payload: any): boolean {
  return Object.values(payload?.niveis_vertente ?? {}).some((n) => typeof n === "number" && n > 0)
    || (payload?.magias_aprendidas?.length ?? 0) > 0;
}

export async function registrarRolagemPericiaAction(
  params: RegistrarRolagemPericiaParams,
): Promise<ResultadoPainel<TableLogEntry> & { fichaApos?: unknown }> {
  const v = await exigirAcessoPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  const ehNarrador = v.acesso.role === "narrator";

  try {
    const semPersonagem = params.characterId === SEM_PERSONAGEM_ID;
    const personagem = semPersonagem ? null : await getCharacterForCampaign(params.campaignId, params.characterId);
    if (!semPersonagem && !personagem) return { ok: false, erro: "Você não pode rolar por este personagem." };
    if (personagem?.archived_at) return { ok: false, erro: "Este personagem está arquivado." };
    const autoria = personagem ? null : await autoriaDaConta(params.campaignId, ehNarrador);

    const regrasDoc = await getCharacterRules().catch(seguirSem("rolagemPainel.getCharacterRules", null));
    const regrasPersonagem = (regrasDoc?.payload as CharacterRulesPayload | undefined) ?? null;
    const ficha = personagem
      ? montarFicha(personagem.id, personagem.name, personagem.payload, regrasPersonagem)
      : fichaZerada(autoria!.nome, regrasPersonagem);

    const atributo = ficha.atributos.find((a) => a.id === params.atributoId);
    if (!atributo) return { ok: false, erro: "Atributo desconhecido para este personagem." };
    const pericia = params.periciaId ? ficha.pericias.find((p) => p.id === params.periciaId) : null;
    if (params.periciaId && !pericia) return { ok: false, erro: "Perícia desconhecida para este personagem." };

    const modificador = inteiroNaFaixa(params.modificador, -MODIFICADOR_MAX, MODIFICADOR_MAX);
    if (modificador == null) return { ok: false, erro: `Modificador fora da faixa (−${MODIFICADOR_MAX} a +${MODIFICADOR_MAX}).` };
    const cd = params.cd == null ? null : typeof params.cd === "number" && Number.isSafeInteger(params.cd) && params.cd >= 1 ? params.cd : null;
    if (params.cd != null && cd == null) return { ok: false, erro: "A CD deve ser um inteiro positivo." };

    // O dado: o teste rola UM d10 (o Dado Normal), e a face tem que
    // ser de um d10 de verdade. É o teto do que dá pra validar de uma
    // simulação que roda no cliente.
    const dados = Array.isArray(params.dados) ? params.dados.map((d) => inteiroNaFaixa(d, 1, FACES_DO_TESTE)) : [];
    if (dados.length !== 1 || dados[0] == null) {
      return { ok: false, erro: "Dados inconsistentes: o teste rola 1d10." };
    }
    // Magista rola também o Dado de Sobrecarga; sem personagem conta
    // como magista. Não magista não grava esse dado.
    const magista = personagem ? ehMagista(personagem.payload) : true;
    const dadoSobrecarga = magista && params.dadoSobrecarga != null ? inteiroNaFaixa(params.dadoSobrecarga, 1, FACES_DO_TESTE) : null;
    if (magista && params.dadoSobrecarga != null && dadoSobrecarga == null) return { ok: false, erro: "Dado de Sobrecarga inválido." };
    const oponenteResultado = params.oponente ? inteiroNaFaixa(params.oponente.resultado, -CD_MAX, CD_MAX) : null;
    if (params.oponente && oponenteResultado == null) return { ok: false, erro: "Resultado do oponente inválido." };
    const oponente = params.oponente && oponenteResultado != null
      ? { resultado: oponenteResultado, iniciou: params.oponente.iniciou === "oponente" ? "oponente" as const : "eu" as const }
      : undefined;

    const resultado = resolverPericia(
      {
        atributoId: atributo.id,
        atributoNome: atributo.nome,
        atributoValor: atributo.valor,
        periciaId: pericia?.id,
        periciaNome: pericia?.nome,
        periciaValor: pericia?.valor ?? 0,
        modificador,
        cd: oponente ? undefined : cd ?? undefined,
        oponente,
      },
      dados as number[],
    );

    const visibility = visibilidadeSegura(params.visibilidade, ehNarrador);
    const payload = {
      // Mesmos campos que a aba Rolagens do Console grava — um
      // formato só de rolagem no `table_logs`, não dois.
      characterId: personagem?.id ?? null,
      characterNome: personagem?.name ?? null,
      ...(autoria ? { autorNome: autoria.nome, autorTipo: autoria.tipo } : {}),
      atributo: resultado.atributoNome,
      atributoValor: resultado.atributoValor,
      pericia: resultado.periciaNome ?? null,
      periciaValor: resultado.periciaValor,
      modificador: resultado.modificador,
      // `regra` separa estes logs (1d10, cap. 13) dos antigos em d8.
      regra: "1d10",
      dados: resultado.dados,
      faces: FACES_DO_TESTE,
      dadoEscolhido: resultado.dadoEscolhido,
      dadoSobrecarga,
      total: resultado.total,
      cd: resultado.cd ?? null,
      oponenteResultado: resultado.oponente?.resultado ?? null,
      oponenteIniciou: resultado.oponente?.iniciou ?? null,
      empate: resultado.empate ?? null,
      sucesso: resultado.sucesso ?? null,
      margem: resultado.margem ?? null,
      classificacaoMargem: resultado.classificacaoMargem ?? null,
      // O feed lê a margem como RÓTULO (`projetarRolagem` usa `txt`);
      // `margem` numérica sozinha não aparecia no card.
      margemRotulo: resultado.classificacaoMargem ? ROTULO_MARGEM[resultado.classificacaoMargem] : null,
      intencaoTipo: params.intencao?.tipo ?? null,
      intencaoNome: params.intencao?.nome ?? null,
      origem: (params.origem ?? ORIGEM_PADRAO).rotulo,
      source: (params.origem ?? ORIGEM_PADRAO).source,
    };
    if (params.usarBrecha) {
      if (!personagem) return { ok: false, erro: "Uma Brecha exige um personagem." };
      const client = await getScopedTableClient();
      const { data, error } = await client.rpc("vtt_publish_class_brecha", {
        p_campaign: params.campaignId, p_actor: personagem.id, p_visibility: visibility, p_roll: payload,
      });
      if (error || !data) return { ok: false, erro: error?.message ?? "Não foi possível aplicar a Brecha." };
      return { ok: true, dados: data.entry as TableLogEntry, fichaApos: data.source };
    }
    const entrada = await addLog({
      campaignId: params.campaignId, characterId: personagem?.id, type: "rolagem_pericia", visibility, payload,
    });
    return { ok: true, dados: entrada };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao registrar a rolagem.") };
  }
}

export interface RegistrarRolagemLivreParams {
  campaignId: string;
  /** Identidade opcional — sem personagem, a autoria é a conta (ou "Narrador"). */
  characterId: string | null;
  /** Faces lidas da física, pareadas com o tipo de dado que as produziu. */
  dados: { faces: number; valor: number }[];
  modificador: number;
  /** `high` = usa o maior dado, `low` = usa o menor, `sum` = soma tudo. */
  modo: "sum" | "high" | "low";
  /**
   * CD opcional, igual à do teste de Ruptura. `null` = sem CD definida.
   *
   * Aqui ela só decide SUCESSO (total ≥ CD) — nunca faixa de margem: as
   * seis faixas são a regra do teste de d10, e uma soma de d4+d20 não é
   * aquele teste. Classificar margem aqui seria inventar regra.
   */
  cd: number | null;
  visibilidade: TableLogVisibility;
}

/**
 * Grava a rolagem livre (bandeja: d4…d20 em qualquer combinação) como
 * `rolagem_expressao` — o mesmo tipo que o Console usa pra expressões,
 * então o feed já sabe desenhar.
 */
export async function registrarRolagemLivreAction(
  params: RegistrarRolagemLivreParams,
): Promise<ResultadoPainel<TableLogEntry>> {
  const v = await exigirAcessoPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  const ehNarrador = v.acesso.role === "narrator";

  try {
    const lancados = Array.isArray(params.dados) ? params.dados : [];
    if (lancados.length === 0) return { ok: false, erro: "Nenhum dado na rolagem." };
    if (lancados.length > DADOS_LIVRES_MAX) return { ok: false, erro: `No máximo ${DADOS_LIVRES_MAX} dados por rolagem.` };
    for (const d of lancados) {
      const faces = inteiroNaFaixa(d?.faces, 2, 100);
      const valor = inteiroNaFaixa(d?.valor, 1, faces ?? 0);
      if (faces == null || valor == null) return { ok: false, erro: "Dados inconsistentes na rolagem livre." };
    }
    const modificador = inteiroNaFaixa(params.modificador, -MODIFICADOR_MAX, MODIFICADOR_MAX);
    if (modificador == null) return { ok: false, erro: `Modificador fora da faixa (−${MODIFICADOR_MAX} a +${MODIFICADOR_MAX}).` };
    const modo = params.modo === "high" || params.modo === "low" ? params.modo : "sum";
    const cd = params.cd == null ? null : inteiroNaFaixa(params.cd, 1, CD_MAX);
    if (params.cd != null && cd == null) return { ok: false, erro: `CD fora da faixa (1 a ${CD_MAX}).` };

    let characterId: string | null = null;
    let characterNome: string | null = null;
    if (params.characterId) {
      const personagem = await getCharacterForCampaign(params.campaignId, params.characterId);
      if (!personagem) return { ok: false, erro: "Você não pode rolar por este personagem." };
      if (personagem.archived_at) return { ok: false, erro: "Este personagem está arquivado." };
      characterId = personagem.id;
      characterNome = personagem.name;
    }

    let autorNome = characterNome;
    let autorTipo: "personagem" | "narrador" | "jogador" = "personagem";
    if (!autorNome) {
      const autoria = await autoriaDaConta(params.campaignId, ehNarrador);
      autorNome = autoria.nome;
      autorTipo = autoria.tipo;
    }

    const valores = lancados.map((d) => Math.trunc(d.valor));
    const base = modo === "high" ? Math.max(...valores) : modo === "low" ? Math.min(...valores) : valores.reduce((a, b) => a + b, 0);
    const total = base + modificador;
    // Expressão canônica no formato que `rollExpression` aceita — o
    // card mostra "3d8+1d6+2", não uma lista solta de números.
    const porFaces = new Map<number, number>();
    for (const d of lancados) porFaces.set(d.faces, (porFaces.get(d.faces) ?? 0) + 1);
    const termos = [...porFaces.entries()].sort((a, b) => a[0] - b[0]).map(([faces, qtd]) => `${qtd}d${faces}`);
    const expressao =
      termos.join("+") + (modificador !== 0 ? (modificador > 0 ? `+${modificador}` : `${modificador}`) : "");

    const entrada = await addLog({
      campaignId: params.campaignId,
      characterId: characterId ?? undefined,
      type: "rolagem_expressao",
      visibility: visibilidadeSegura(params.visibilidade, ehNarrador),
      payload: {
        characterId,
        characterNome,
        autorNome,
        autorTipo,
        expressao,
        // Números puros: é o que `projetarRolagem` lê pra desenhar os
        // dados no card (o formato de termos do Console não aparece lá).
        dados: valores,
        termos: lancados.map((d) => ({ faces: d.faces, valor: d.valor })),
        modificador,
        modo,
        total,
        cd,
        sucesso: cd == null ? null : total >= cd,
        source: "vtt_mesa_dados",
      },
    });
    return { ok: true, dados: entrada };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao registrar a rolagem.") };
  }
}
