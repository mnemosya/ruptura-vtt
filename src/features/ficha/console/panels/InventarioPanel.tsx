"use client";
import { useAjustesDaMesa } from "@/features/campanhas/sessao/useAjustesDaMesa";
import { itemDescription } from "@/lib/character/itemDescription";
import { ammunitionType } from "@/lib/character/ammunitionType";
import { itemDisplayName } from "@/lib/character/itemDisplayName";
import { itemPropertyPresentation } from "@/lib/character/itemPropertyPresentation";
import { ehMochilaMk } from "@/lib/character/backpacks";

/**
 * Aba INVENTÁRIO — a lista de itens do personagem, com detalhe ao lado.
 *
 * A disposição vem do desenho (nó 159:40520), que está copiado fiel na
 * galeria de estilos (`/dev/estilos`, aba "Inventário (Figma)") e
 * traduzido para a paleta do Console na aba ao lado. Aqui é a versão
 * VIVA: os mesmos blocos, com dados reais e as ações ligadas.
 *
 * Três coisas que este painel NÃO faz, de propósito:
 *
 *   - não calcula regra. Espaços ocupados, capacidade e o que pesa
 *     vêm prontos de `api.carga` (regra em `lib/character/carga.ts`);
 *     mover, usar, somar e descartar são chamadas de `api`, que por
 *     sua vez chamam fluxos que já logam e salvam.
 *
 *   - não mantém glossário. Os termos grifados dentro dos textos saem
 *     de `api.glossario`, que é conteúdo publicado.
 *
 *   - não tem arte por item. O desenho usa uma ilustração por item, mas
 *     esse acervo ainda não existe.
 */

import { useCallback, useState, type ReactNode } from "react";
import { espacosDaInstancia, espacosDoItem } from "@/lib/character/carga";
import { ocupacao } from "@/lib/character/supportLoadout";
import { somaCorpoNoDano, somarCorpoNoDano } from "@/lib/character/attackWeapon";
import type { InventoryItemInstance, ItemContent, ItemLoadoutState } from "@/lib/character";
import { precoDaInstancia } from "@/lib/character/inventory";
import { TextoComRegras } from "../TextoComRegras";
import { itemCabeNoSlot, type BodySlotId } from "../slots";
import type { ConsoleApi } from "../types";
import { SEM_MESA, type NaMesa } from "../naMesa";
import { deriveItemUseKind } from "@/lib/character/itemUse";
import { pecaDe } from "./EquipmentPanel";
import { CabecalhoModulo } from "./CabecalhoModulo";
import { InventarioHud, type DestinoHud, type ItemHud, type LocalHud } from "@/features/inventario/InventarioHud";
import { MercadoHud, type ProdutoHud } from "./hud/MercadoHud";
import { JanelaMercado } from "./hud/JanelaMercado";
import { marketEscalpoParents } from "@/lib/character/marketEscalpos";
import { ARS_CONTENT_ID, ARS_REGIOES, type ArsRegiao } from "@/lib/character/escalpos";
import { Wrench } from "lucide-react";
import { ehObjetoDeHandout } from "@/lib/campaign/handoutItem";
import { lerNaMesa } from "@/features/vtt/handouts/mime";
import { dadosEscalpo } from "@/lib/character/escalpoPresentation";

/**
 * Categoria → VERTENTE. A cor de um item é a vertente dele, e essa
 * paleta já é canônica no VTT (`--rv-vertente-cor`, vtt.css — a mesma
 * do disco do token e da trilha de rodadas). Nenhum hexadecimal de
 * tipo mora neste arquivo.
 *
 * As dez categorias publicadas caem nas seis vertentes: munição segue
 * a arma que alimenta (cinética); armadura segue escudo (material);
 * ferramenta, dispositivo e veículo são o guarda-chuva "utilitário"
 * (sináptica).
 */
export const VERTENTE_DA_CATEGORIA: Record<string, string> = {
  arma: "cinetica",
  municao: "cinetica",
  explosivo: "energetica",
  vertina: "cognitiva",
  escudo: "material",
  armadura: "material",
  farmacia: "biotica",
  ferramenta: "sinaptica",
  dispositivo: "sinaptica",
  veiculo: "sinaptica",
};

const ROTULO_DO_ESTADO: Record<ItemLoadoutState, string> = {
  equipado: "Equipado",
  empunhado: "Empunhado",
  acesso_rapido: "Acesso rápido",
  mochila: "Mochila",
  abrigo: "Abrigo",
};

/**
 * Para onde "Mover" pode mandar um item.
 *
 * `slot` presente = vai pelo paper doll (`api.equiparNoSlot`), que já
 * trata armadura/escudo pelo fluxo defensivo; a compatibilidade sai de
 * `itemCabeNoSlot`, a MESMA regra que a aba de Equipamentos usa (uma
 * vertina não cabe em arma primária porque a categoria dela não é
 * "arma"). `estado` presente = mudança direta de loadout.
 *
 * Encaixes defensivos, traje e suporte aparecem para os itens compatíveis,
 * usando o mesmo fluxo da aba de Equipamentos.
 *
 * "Mochila" não estava na lista pedida, mas entrou: sem ela um item
 * mandado ao abrigo não teria como voltar.
 */
const DESTINOS: {
  id: string;
  label: string;
  slot?: BodySlotId;
  estado?: ItemLoadoutState;
  /** Sem caminho no servidor ainda — aparece, mas não clica. */
  indisponivel?: string;
}[] = [
  { id: "arma_primaria", label: "Arma primária", slot: "arma_primaria" },
  { id: "arma_secundaria", label: "Arma secundária", slot: "arma_secundaria" },
  { id: "cabeca", label: "Cabeça", slot: "cabeca" },
  { id: "tronco", label: "Tronco", slot: "tronco" },
  { id: "membro_superior", label: "Braços", slot: "membro_superior" },
  { id: "membro_inferior", label: "Pernas", slot: "membro_inferior" },
  { id: "acessorio_1", label: "Acessório 1", slot: "acessorio_1" },
  { id: "acessorio_2", label: "Acessório 2", slot: "acessorio_2" },
  { id: "estrutura_dorsal", label: "Estrutura dorsal", slot: "estrutura_dorsal" },
  { id: "locomocao", label: "Locomoção", slot: "locomocao" },
  { id: "mochila_equipada", label: "Mochila equipada", slot: "mochila_equipada" },
  { id: "traje", label: "Traje", slot: "traje" },
  { id: "suporte_municao", label: "Suporte de munição", slot: "suporte_municao" },
  { id: "equipado", label: "Equipado", estado: "equipado" },
  { id: "acesso_rapido_1", label: "Acesso rápido 1", slot: "acesso_rapido_1" },
  { id: "acesso_rapido_2", label: "Acesso rápido 2", slot: "acesso_rapido_2" },
  { id: "mochila", label: "Mochila", estado: "mochila" },
  { id: "abrigo", label: "Abrigo", estado: "abrigo" },
];

const REGIOES_CORPO = DESTINOS.filter((d): d is typeof d & { slot: BodySlotId } =>
  d.slot === "cabeca" || d.slot === "tronco" || d.slot === "membro_superior" || d.slot === "membro_inferior");

const OCULTAVEL_ROTULO: Record<string, string> = {
  sim: "Sim",
  parcial: "Parcialmente",
  nao: "Não",
};

/**
 * Ocultável? — e a lacuna de conteúdo por trás disto.
 *
 * `ocultavel` existe no payload SÓ de armadura e escudo. Nenhuma arma
 * declara o campo, e a linha precisa aparecer para elas.
 *
 * ⚠ REGRA A CONFIRMAR: na ausência do campo, a resposta sai da
 * `classe_porte`. Ocultar é uma pergunta de TAMANHO, e porte é o único
 * dado de tamanho que o item tem — leve esconde, pesada não esconde,
 * média esconde mal. Isso devolve Adaga (leve) = "Sim", que é o que o
 * dono do sistema afirmou, e Metralhadora (pesada) = "Não". Mas é
 * DERIVAÇÃO, não dado: no dia em que as armas declararem `ocultavel`,
 * o campo manda e esta tabela sai de cena.
 *
 * `null` = não dá para responder (item sem porte e sem o campo, caso
 * dos consumíveis) — e aí a linha não aparece, em vez de mostrar um
 * traço que não informa nada.
 */
const OCULTAVEL_POR_PORTE: Record<string, string> = {
  leve: "Sim",
  media: "Parcialmente",
  pesada: "Não",
};

export function descricaoDeOcultavel(modelo: ItemContent | undefined): string | null {
  if (!modelo) return null;
  if (modelo.ocultavel) return OCULTAVEL_ROTULO[modelo.ocultavel] ?? modelo.ocultavel;
  if (modelo.classePorte) return OCULTAVEL_POR_PORTE[modelo.classePorte] ?? null;
  return null;
}

/**
 * CARTEIRA (INV-03) — leitura e edição do contrato `carteira` que já
 * existe (PRD 13.1: três saldos separados, nunca uma soma única).
 *
 * O campo aceita as três formas de mexer no saldo, porque as três são
 * gestos reais: o valor final (`900`), um delta (`+250`, `-150`) e uma
 * conta escrita por cima do que já estava lá (`3000-555`).
 *
 * A terceira existe porque o campo abre COM o saldo dentro: clicar no
 * valor e continuar digitando produz `3000-555` naturalmente, e a
 * primeira versão recusava justamente esse caso — o mais provável de
 * todos.
 *
 * A conta é resolvida NO ENVIO, contra o saldo que está na ficha
 * naquele instante, e o que vai para o servidor é o valor absoluto.
 * Mandar o delta faria o resultado depender de quando a tela
 * renderizou.
 *
 * A escrita segue o caminho de qualquer alteração de ficha, que
 * revalida controle no servidor — nenhuma porta nova.
 *
 * Aretz em destaque, porque é a moeda corrente. CDI e CDI craqueada só
 * aparecem quando há saldo: três zeros lado a lado dariam a impressão
 * de três carteiras vazias, quando na verdade a pessoa só nunca
 * encostou nas outras duas.
 */
export function saldoDoTexto(texto: string, saldo: number): number | null {
  // Separador de milhar do que já estava na tela sai fora; espaços
  // também, para `3000 - 555` valer o mesmo que `3000-555`.
  const bruto = texto.trim().replace(/\./g, "").replace(/\s+/g, "");
  if (!/^[+-]?\d+([+-]\d+)*$/.test(bruto)) return null;
  /* Começando com sinal (`+250`), é DELTA sobre o saldo; sem sinal
     inicial (`3000-555`), é uma CONTA a resolver — é o que sai de
     clicar no valor e continuar digitando. */
  const soma = (bruto.match(/[+-]?\d+/g) ?? []).map(Number).reduce((a, b) => a + b, 0);
  return /^[+-]/.test(bruto) ? saldo + soma : soma;
}

/** Os três estados de porte no corpo caem na aba "Equipado". */
const LOCAL_DO_ESTADO: Record<ItemLoadoutState, LocalHud> = {
  equipado: "equipado",
  empunhado: "equipado",
  acesso_rapido: "equipado",
  mochila: "mochila",
  abrigo: "abrigo",
};

/**
 * Instância + modelo → o que o HUD desenha. Toda a leitura de conteúdo
 * mora aqui; o `InventarioHud` não conhece `ItemContent`.
 */
export function itemDoHud(api: ConsoleApi, instancia: InventoryItemInstance): ItemHud {
  const modelo = api.catalogo.get(instancia.itemSlug);
  const objeto = !!instancia.origemHandout && ehObjetoDeHandout(instancia.itemSlug);
  const categoria = modelo?.categoria ?? instancia.categoria;
  const dano = descricaoDoDano(modelo, api.character.atributos.corpo ?? 0);
  const alcance = descricaoDoAlcance(modelo);
  const ocultavel = descricaoDeOcultavel(modelo);

  const linhas: { rotulo: string; valor: string }[] = [];
  const porte = descricaoDoPorte(modelo);
  if (porte) linhas.push({ rotulo: "Porte", valor: porte });
  const municao = descricaoDaMunicao(modelo);
  if (municao) linhas.push({ rotulo: "Munição", valor: municao });
  if (alcance) linhas.push({ rotulo: "Alcance", valor: alcance });
  if (modelo?.maos) linhas.push({ rotulo: "Mãos", valor: String(modelo.maos) });
  if (modelo?.alcanceArremessoMetros != null) linhas.push({ rotulo: "Arremesso", valor: `${modelo.alcanceArremessoMetros} m` });
  if (modelo?.areaMetros != null) linhas.push({ rotulo: "Alvo", valor: `${modelo.areaMetros} m de raio` });
  if (modelo?.custoPaUsoTexto) linhas.push({ rotulo: "Duração", valor: modelo.custoPaUsoTexto });
  if (ocultavel) linhas.push({ rotulo: "Ocultável", valor: ocultavel });

  const propriedades = api.propriedadesDoItem(instancia.id).map(t => itemPropertyPresentation(t, modelo).nome);
  const descricao = itemDescription(modelo, [...linhas.map(l => l.rotulo), ...(dano ? ["Dano"] : []),
    ...(propriedades.length ? ["Propriedades"] : []), ...(modelo?.custoPaUso != null ? ["Custo"] : []),
    ...(modelo?.municaoMax != null ? ["Munição"] : []), ...(modelo?.cargasMax != null ? ["Cargas"] : [])]);
  const local = LOCAL_DO_ESTADO[instancia.estado];
  return {
    id: instancia.id,
    nome: itemDisplayName(instancia, modelo),
    weaponName: modelo?.nome,
    temaCategoria: modelo ? temaDoModelo(modelo) : undefined,
    categoria,
    categoriaRotulo: modelo?.categoria_label ?? (objeto ? "Objeto" : categoria),
    regioes: modelo?.regioes,
    vertente: VERTENTE_DA_CATEGORIA[categoria] ?? "nenhuma",
    raridade: modelo?.raridade ?? null,
    quantidade: instancia.quantidade,
    local,
    localRotulo: local === "equipado" && instancia.estado !== "equipado" ? ROTULO_DO_ESTADO[instancia.estado] : undefined,
    tipo: modelo ? grupoESubDoModelo(modelo).tipo ?? null : null,
    espacosPorItem: objeto ? 0 : espacosDoItem(modelo),
    ocupa: espacosDaInstancia(instancia, modelo),
    preco: precoDaInstancia(instancia, modelo),
    precoDoLivro: modelo?.preco ?? null,
    precoEditado: instancia.precoProprio != null,
    descricao: descricao ? <TextoComRegras texto={descricao} glossario={api.glossario} /> : null,
    destaque: dano ? { rotulo: "Dano", valor: dano.dado, sufixo: dano.tipo } : null,
    pa: modelo?.custoPaUso ?? null,
    cargas: modelo?.cargasMax != null ? [instancia.cargasAtual ?? modelo.cargasMax, modelo.cargasMax] : null,
    municao: modelo?.municaoMax != null ? [instancia.municaoAtual ?? modelo.municaoMax, modelo.municaoMax] : null,
    linhas,
    propriedades,
    usavel: objeto || (modelo != null && (modelo.custoPaUso != null || modelo.cargasMax != null)),
    examinar: objeto,
  };
}

/**
 * Grupos de topo do Mercado — as seções do conteúdo publicado, que o slug
 * carrega como prefixo (`armas_…`, `armaduras_e_escudos_…`). Um grupo pode
 * juntar várias categorias (Armaduras e escudos = armadura + escudo).
 */
const GRUPOS_MERCADO: { prefixo: string; nome: string }[] = [
  { prefixo: "acessorios", nome: "Acessórios" },
  { prefixo: "armaduras", nome: "Armaduras" },
  { prefixo: "escudos", nome: "Escudos" },
  { prefixo: "armas", nome: "Armas" },
  { prefixo: "dispositivos_tecnologicos", nome: "Dispositivos" },
  { prefixo: "drones_e_robos", nome: "Drones e robôs" },
  { prefixo: "escalpos", nome: "Escalpos" },
  { prefixo: "explosivos", nome: "Explosivos" },
  { prefixo: "farmacia", nome: "Farmácia" },
  { prefixo: "ferramentas_e_utilidades", nome: "Ferramentas" },
  { prefixo: "municao", nome: "Munição" },
  { prefixo: "mobilidade", nome: "Mobilidade" },
  { prefixo: "trajes", nome: "Trajes" },
  { prefixo: "vertinas", nome: "Vertinas" },
];

/** Subcategoria pela categoria, quando o grupo junta mais de uma. */
const SUB_DA_CATEGORIA: Record<string, string> = {
  modulo_escalpo: "Módulos de escalpo", veneno: "Venenos", dispositivo: "Dispositivos",
  veiculo: "Veículos", modulo_veicular: "Módulos veiculares", mobilidade: "Equipamentos de mobilidade",
};

/** "ARMAS DE FOGO" → "Armas de fogo". */
const frase = (t: string) => t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1).toLocaleLowerCase("pt-BR");
/** Leves → médias → pesadas, pelo fim do nome (cobre "médias" e "médios"). */
const ORDEM_PESO = ["leves", "dias", "dios", "pesadas", "pesados"];

/** Ordem das subcategorias na lista lateral; as não listadas vêm depois. */
const ORDEM_SUB = [
  "Armas brancas", "Armas de disparo", "Armas corpo a corpo", "Armas de arremesso e disparo", "Armas de fogo", "Armas de energia", "Armas de cristalídeo",
  "Equipamentos de mobilidade", "Veículos", "Módulos veiculares",
];

/**
 * Munição tem grupo próprio, fora de Armas (no conteúdo ela vive em
 * `armas_…`). O `subtipo` diz o tipo: "Flecha", "Virote", "Munição"
 * (balística) e "Célula". O nome do item não diz o tipo ("Explosiva"),
 * então o cartão leva a etiqueta.
 */
const MUNICAO: Record<string, { sub: string; tipo: string; ordem: number }> = {
  Flecha: { sub: "Flechas e virotes", tipo: "Flecha", ordem: 0 },
  Virote: { sub: "Flechas e virotes", tipo: "Virote", ordem: 0 },
  "Munição": { sub: "Munição balística", tipo: "Bala", ordem: 1 },
  "Célula": { sub: "Células de energia", tipo: "Célula", ordem: 2 },
};

/**
 * O inventário usa o tema do grupo do Mercado. Só Equipamentos distingue
 * armaduras pela proteção física, energética ou híbrida.
 */
export function temaDoModelo(modelo: ItemContent, contexto: "inventario" | "equipamentos" = "inventario"): string | undefined {
  const nome = grupoESubDoModelo(modelo).grupo?.nome;
  const tipo = modelo.tipoProtecao?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (contexto === "equipamentos" && modelo.categoria === "armadura" && (tipo === "fisica" || tipo === "energetica" || tipo === "hibrida")) return `armaduras ${tipo}`;
  return nome;
}

export function grupoESubDoModelo(modelo: ItemContent): Pick<ProdutoHud, "grupo" | "sub" | "subOrdem" | "tipo"> {
  /* Armaduras e escudos vêm da mesma seção do conteúdo
     (`armaduras_e_escudos_…`), mas são grupos separados no Mercado. O
     subtipo do conteúdo vira a subcategoria ("ARMADURAS LEVES" → "Armaduras leves"). */
  if (modelo.categoria === "armadura" || modelo.categoria === "escudo") {
    const g = GRUPOS_MERCADO.find((x) => x.prefixo === (modelo.categoria === "armadura" ? "armaduras" : "escudos"))!;
    const sub = modelo.subtipo ? frase(modelo.subtipo) : null;
    return { grupo: { id: g.prefixo, nome: g.nome }, sub, subOrdem: sub ? ORDEM_PESO.findIndex((p) => sub.endsWith(p)) : undefined };
  }
  if (modelo.categoria === "municao") {
    const g = GRUPOS_MERCADO.find((x) => x.prefixo === "municao")!;
    const tipo = ammunitionType(modelo);
    const m = tipo ? MUNICAO[tipo] : undefined;
    return { grupo: { id: g.prefixo, nome: g.nome }, sub: m?.sub ?? null, subOrdem: m?.ordem, tipo: m?.tipo ?? null };
  }
  // Categorias canônicas não dependem dos prefixos históricos dos slugs.
  // Aljava mantém a identidade legada `aljava`; suportes novos usam `ferramentas_`.
  const grupoCategoria = modelo.categoria === "ferramenta" || modelo.categoria === "utilidade"
    ? "ferramentas_e_utilidades"
    : modelo.categoria === "dispositivo" ? "dispositivos_tecnologicos" : null;
  const g = GRUPOS_MERCADO.find((x) => grupoCategoria
    ? x.prefixo === grupoCategoria
    : modelo.categoria === "escalpo"
    ? x.prefixo === "escalpos"
    : !["municao", "armaduras", "escudos"].includes(x.prefixo) && modelo.slug.startsWith(`${x.prefixo}_`));
  if (!g) return {};
  // Armas se dividem pelo subtipo do conteúdo ("ARMAS DE FOGO" → "Armas de fogo").
  const sub = (modelo.categoria === "arma" || modelo.categoria === "escalpo") && modelo.subtipo
    ? frase(modelo.linha ?? modelo.subtipo)
    : g.prefixo === "dispositivos_tecnologicos" ? null : SUB_DA_CATEGORIA[modelo.categoria] ?? null;
  const i = sub ? ORDEM_SUB.indexOf(sub) : -1;
  return { grupo: { id: g.prefixo, nome: g.nome }, sub, subOrdem: i >= 0 ? i : undefined,
    tipo: modelo.categoria === "escalpo" ? modelo.subtipo : modelo.categoria === "mobilidade" && modelo.posicaoMobilidade === "estrutura_dorsal" ? "Estrutura dorsal" : undefined };
}

/** Modelo do catálogo → produto do Mercado. Mesma leitura de conteúdo da ficha do item. */
export function produtoDoModelo(api: Pick<ConsoleApi, "catalogo" | "glossario" | "propriedadesCatalogo">, modelo: ItemContent): ProdutoHud {
  const dano = descricaoDoDano(modelo);
  const alcance = descricaoDoAlcance(modelo);
  const ocultavel = descricaoDeOcultavel(modelo);
  const linhas: { rotulo: string; valor: string }[] = [];
  const porte = descricaoDoPorte(modelo);
  if (porte) linhas.push({ rotulo: "Porte", valor: porte });
  const municao = descricaoDaMunicao(modelo);
  if (municao) linhas.push({ rotulo: "Munição", valor: municao });
  if (alcance) linhas.push({ rotulo: "Alcance", valor: alcance });
  if (modelo?.maos) linhas.push({ rotulo: "Mãos", valor: String(modelo.maos) });
  if (modelo.alcanceArremessoMetros != null) linhas.push({ rotulo: "Arremesso", valor: `${modelo.alcanceArremessoMetros} m` });
  if (modelo.areaMetros != null) linhas.push({ rotulo: "Área", valor: `${modelo.areaMetros} m de raio` });
  // Armadura/escudo: CONTRA O QUÊ protege (física/energética/híbrida) e ONDE (regiões).
  const PROTECAO: Record<string, string> = { fisica: "Física", energetica: "Energética", hibrida: "Híbrida" };
  const tipoProt = modelo.tipoProtecao?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (tipoProt && PROTECAO[tipoProt]) linhas.push({ rotulo: "Proteção", valor: PROTECAO[tipoProt] });
  if (modelo.categoria === "armadura" && modelo.regioes.length > 0) {
    const NOMES: Record<string, string> = { cabeca: "Cabeça", tronco: "Tronco", bracos: "Braços", pernas: "Pernas" };
    const nomes = modelo.regioes.map((r) => NOMES[r] ?? r);
    linhas.push({ rotulo: "Cobertura", valor: nomes.length >= 4 ? "Corpo inteiro" : nomes.join(", ") });
  }
  if (modelo.mitMax != null) linhas.push({ rotulo: "MIT", valor: String(modelo.mitMax) });
  if (modelo.pdMax != null) linhas.push({ rotulo: "PD", valor: String(modelo.pdMax) });
  if (ocultavel) linhas.push({ rotulo: "Ocultável", valor: ocultavel });
  const termos = new Map((api.propriedadesCatalogo ?? api.glossario.filter(t => t.tipo === "propriedade")).map(t => [t.slug, t]));
  const propriedades = modelo.propertySlugs.map(s => itemPropertyPresentation(termos.get(s) ?? { slug: s, nome: s, descricao: null }, modelo).nome);
  const descricao = itemDescription(modelo, [...linhas.map(l => l.rotulo), ...(dano ? ["Dano"] : []),
    ...(propriedades.length ? ["Propriedades"] : []), ...(modelo.custoPaUso != null ? ["Custo"] : []),
    ...(modelo.municaoMax != null ? ["Munição"] : []), ...(modelo.cargasMax != null ? ["Cargas"] : [])]);
  return {
    slug: modelo.slug,
    nome: modelo.nome,
    categoria: modelo.categoria,
    categoriaRotulo: modelo.categoria_label ?? modelo.categoria,
    regioes: modelo.regioes,
    vertente: VERTENTE_DA_CATEGORIA[modelo.categoria] ?? "nenhuma",
    preco: modelo.preco ?? 0,
    espacos: espacosDoItem(modelo),
    espacosTexto: modelo.espacosTexto,
    raridade: modelo.raridade ?? null,
    descricao: descricao ? <TextoComRegras texto={descricao} glossario={api.glossario} /> : null,
    destaque: dano ? { rotulo: "Dano", valor: dano.dado, sufixo: dano.tipo } : null,
    propriedades,
    descricoesPropriedades: Object.fromEntries(modelo.propertySlugs.map(slug => {
      const termo = termos.get(slug);
      const apresentada = itemPropertyPresentation(termo ?? { slug, nome: slug, descricao: null }, modelo);
      return [apresentada.nome, apresentada.descricao];
    })),
    linhas,
    pa: modelo.custoPaUso ?? null,
    municao: modelo.municaoMax,
    cargas: modelo.cargasMax ?? null,
    ...grupoESubDoModelo(modelo),
    parentSlugs: marketEscalpoParents(modelo, api.catalogo),
    ...(modelo.nome.toLocaleLowerCase("pt-BR") === "cdi craqueada" ? {
      grupo: { id: "escalpos", nome: "Escalpos" }, sub: "Identidade",
    } : {}),
  };
}

export function InventarioPanel({ api, naMesa = SEM_MESA, onGerenciarSuporte }: { api: ConsoleApi; naMesa?: NaMesa; onGerenciarSuporte?: (id: string) => void }) {
  const [mercado, setMercado] = useState(false);
  // Configurações da mesa: com o Mercado fechado, o jogador não compra pela ficha.
  const mesa = useAjustesDaMesa();
  const mercadoFechado = mesa.naMesa && !mesa.ehNarrador && !mesa.ajustes.mercadoAberto;
  const fecharMercado = useCallback(() => setMercado(false), []);
  const inventario = api.character.inventario ?? [];
  const mochilaEquipada = inventario.find(i => i.estado === "equipado" && ehMochilaMk(api.catalogo.get(i.itemSlug)));
  const mochilas = inventario.filter(i => i.quantidade === 1 && ehMochilaMk(api.catalogo.get(i.itemSlug)));
  const itens = inventario.map((i) => itemDoHud(api, i));
  const porId = new Map(inventario.map((i) => [i.id, i]));
  const aretz = api.character.carteira?.aretz_informal ?? null;
  const definirAretz = (texto: string) => {
    if (aretz == null) return null;
    const alvo = saldoDoTexto(texto, aretz);
    if (alvo == null) return "Use um número, ou some e subtraia: +250, -150, 3000-555.";
    api.definirCarteira("aretz_informal", alvo);
    return null;
  };

  const destinosDe = (item: ItemHud): DestinoHud[] => {
    const instancia = porId.get(item.id);
    const modelo = instancia ? api.catalogo.get(instancia.itemSlug) : undefined;
    // Armadura de várias regiões veste todas de uma vez: um destino só.
    const regioesArmadura = modelo?.categoria === "armadura" ? REGIOES_CORPO.filter((d) => itemCabeNoSlot(modelo, d.slot)) : [];
    const coberturaUnica = regioesArmadura.length > 1 ? (regioesArmadura.find((d) => d.id === "tronco") ?? regioesArmadura[0]).id : null;
    const coberturaRotulo = regioesArmadura.length >= 4 ? "Corpo inteiro" : regioesArmadura.map((d) => d.label).join(" e ");
    return DESTINOS.filter((d) => {
      if (coberturaUnica && regioesArmadura.some((r) => r.id === d.id) && d.id !== coberturaUnica) return false;
      // Os encaixes específicos aparecem quando aceitam este item.
      if (d.slot && !["arma_primaria", "arma_secundaria", "acesso_rapido_1", "acesso_rapido_2"].includes(d.slot)) return itemCabeNoSlot(modelo, d.slot);
      if (d.id === "equipado") return !!modelo && !modelo.suporteMunicao && ["acessorio", "mobilidade", "veiculo"].includes(modelo.categoria);
      return true;
    }).map((d) => {
      const cabe = d.slot ? itemCabeNoSlot(modelo, d.slot) : true;
      const jaEsta = d.estado != null && instancia?.estado === d.estado;
      return {
        id: d.id,
        rotulo: d.id === coberturaUnica ? coberturaRotulo : d.label,
        motivo: d.indisponivel ?? (!cabe
          ? `${item.categoriaRotulo} não vai para ${d.label.toLocaleLowerCase("pt-BR")}.`
          : jaEsta ? "O item já está aqui." : null),
      };
    }).concat(instancia ? destinosDeSuporte(instancia) : [])
      .concat(destinosDeInstalacao(modelo))
      // O bando recebe a instância inteira, pela transação do servidor.
      .concat(api.mandarParaBando ? [{ id: "bando", rotulo: "Bando", motivo: null }] : []);
  };

  /* Módulo entra num escalpo compatível já instalado, com espaço livre. */
  const destinosDeModulo = (modelo: ItemContent, icone: ReactNode): DestinoHud[] => {
    if (!api.escalpos.instalarModulo) return [];
    const pais = marketEscalpoParents(modelo, api.catalogo);
    const alvos = (api.character.escalpos_instalados ?? []).filter((e) => {
      if (!pais.includes(e.contentId)) return false;
      const espacos = dadosEscalpo(api.escalpos.catalogo.find((m) => m.slug === e.contentId)).modulos;
      return espacos == null || (e.modulos?.length ?? 0) < espacos;
    });
    const nomes = alvos.map((e) => e.nomeCustomizado || api.catalogo.get(e.contentId)?.nome || e.contentId);
    return alvos.map((e, i) => {
      const repetido = nomes.filter((n) => n === nomes[i]).length > 1;
      const nome = repetido ? `${nomes[i]} · ${nomes.slice(0, i + 1).filter((n) => n === nomes[i]).length}` : nomes[i];
      return { id: `instalar-modulo:${e.id}`, rotulo: nome, acao: alvos.length === 1 ? "Instalar" : `Instalar em ${nome}`, icone, principal: alvos.length === 1, motivo: null };
    });
  };

  /* Escalpo sai do inventário para a aba Escalpos. A ARS pede a região,
     então vira uma ação por região livre. */
  const destinosDeInstalacao = (modelo: ItemContent | undefined): DestinoHud[] => {
    const icone = <Wrench aria-hidden="true" />;
    if (modelo?.categoria === "modulo_escalpo") return destinosDeModulo(modelo, icone);
    if (modelo?.categoria !== "escalpo") return [];
    if (modelo.slug !== ARS_CONTENT_ID) return [{ id: "instalar", rotulo: "Instalar", acao: "Instalar", icone, principal: true, motivo: null }];
    const ocupadas = new Set((api.character.escalpos_instalados ?? []).filter((e) => e.contentId === ARS_CONTENT_ID).map((e) => e.regiaoArs));
    return ARS_REGIOES.filter((r) => !ocupadas.has(r.id)).map((r) => ({
      id: `instalar:${r.id}`, rotulo: r.nome, acao: `Instalar: ${r.nome.toLocaleLowerCase("pt-BR")}`, icone, motivo: null,
    }));
  };

  /* Munição solta pode ir direto para um suporte (cartucheira/aljava)
     que a aceite — o mesmo caminho da bancada, só que de uma vez. */
  const destinosDeSuporte = (instancia: InventoryItemInstance): DestinoHud[] => {
    if (instancia.estado !== "mochila" && instancia.estado !== "acesso_rapido") return [];
    return inventario.filter((s) => s.aljava && s.id !== instancia.id && s.estado !== "abrigo").flatMap((s) => {
      const bancada = api.bancadaSuporte(s.id);
      const linha = bancada?.linhas.find((l) => l.contentSlug === instancia.itemSlug);
      if (!bancada || !linha) return [];
      const livre = bancada.capacidade - ocupacao(bancada.linhas, bancada.linhas.map((l) => l.dentro));
      const nome = api.catalogo.get(s.itemSlug)?.nome ?? s.itemNome;
      return [{ id: `suporte:${s.id}`, rotulo: nome, motivo: livre < linha.peso ? `${nome} está cheia.` : null }];
    });
  };

  const moverParaSuporte = (instanceId: string, suporteId: string) => {
    const instancia = porId.get(instanceId);
    const bancada = api.bancadaSuporte(suporteId);
    const linha = bancada?.linhas.find((l) => l.contentSlug === instancia?.itemSlug);
    if (!instancia || !bancada || !linha) return;
    const livre = bancada.capacidade - ocupacao(bancada.linhas, bancada.linhas.map((l) => l.dentro));
    const leva = Math.min(instancia.quantidade, linha.fora, Math.floor(livre / linha.peso));
    if (leva > 0) api.abastecerSuporte(suporteId, { [linha.contentSlug]: linha.dentro + leva });
  };

  return (
    /* A moldura e o cabeçalho canônicos do Console (os mesmos da aba de
       Equipamentos); o miolo é o HUD do protótipo. */
    <section aria-label="Inventário" className="rc-eq-outer">
      <div className="rc-eq-card-outer rc-inv-moldura">
        <CabecalhoModulo id="ID://INVENTÁRIO" mod="MOD.INVENTORY // 06" />
        <div className="rc-inv" data-testid="console-inventario">
          <InventarioHud
            itens={itens}
            onReordenar={api.somenteLeitura ? undefined : api.reordenarInventario}
            nomeMochilaEquipada={mochilaEquipada ? api.catalogo.get(mochilaEquipada.itemSlug)?.nome : "Sem mochila"}
            mochilas={mochilas.map((i, index) => {
              const nome = api.catalogo.get(i.itemSlug)?.nome ?? i.itemNome;
              return { id: i.id, nome: mochilas.filter(m => m.itemSlug === i.itemSlug).length > 1 ? `${nome} · ${index + 1}` : nome };
            })}
            mochilaEquipadaId={mochilaEquipada?.id}
            onSelecionarMochila={api.somenteLeitura ? undefined : (id) => api.equiparNoSlot(id, "mochila_equipada")}
            capacidade={api.carga.capacidade}
            aretz={aretz}
            somenteLeitura={api.somenteLeitura}
            onDefinirAretz={definirAretz}
            destinosDe={destinosDe}
            onUsar={(id) => {
              // Objeto de handout: abre o documento na mesa (Examinar).
              const inst = api.character.inventario?.find((i) => i.id === id);
              if (inst?.origemHandout && ehObjetoDeHandout(inst.itemSlug)) return lerNaMesa(inst.origemHandout, "entregue");
              const modelo = inst && api.catalogo.get(inst.itemSlug);
              // Na mesa, a mesma tela de Usar item do mapa: em quem, e o custo de sacar.
              if (modelo && deriveItemUseKind(modelo) && inst.estado !== "abrigo" && naMesa.fazer({ faz: "opcao", chave: `item:${id}` })) return;
              api.usarItem(id);
            }}
            onAjustar={(id, d) => api.ajustarQuantidade(id, d)}
            onMover={(id, destinoId) => {
              if (destinoId.startsWith("suporte:")) return moverParaSuporte(id, destinoId.slice(8));
              if (destinoId === "bando") return void api.mandarParaBando?.(id);
              if (destinoId.startsWith("instalar-modulo:")) return api.escalpos.instalarModulo?.(id, destinoId.slice(16));
              if (destinoId === "instalar" || destinoId.startsWith("instalar:")) {
                const slug = porId.get(id)?.itemSlug;
                if (slug) api.escalpos.instalar(slug, destinoId.split(":")[1] as ArsRegiao | undefined, id);
                return;
              }
              const d = DESTINOS.find((x) => x.id === destinoId);
              if (d?.slot) api.equiparNoSlot(id, d.slot);
              else if (d?.estado) api.moverItemPara(id, d.estado);
            }}
            onDefinirPreco={api.somenteLeitura ? undefined : api.definirPrecoDoItem}
            onDescartar={(id) => api.descartarItem(id)}
            onGerenciarSuporte={api.somenteLeitura ? undefined : onGerenciarSuporte}
            // O modal de item é o MESMO da aba Equipamentos.
            fichaDe={(id) => { const inst = api.character.inventario?.find((i) => i.id === id); return inst ? pecaDe(api, inst) : null; }}
            onAbrirMercado={api.somenteLeitura || mercadoFechado ? undefined : () => setMercado(true)}
          />
        </div>
      </div>
      {/* O Mercado é uma janela própria, fora da moldura do Console. */}
      {mercado && (
        <JanelaMercado onFechar={fecharMercado}>
          {(fechar) => <MercadoHud
            produtos={[...api.catalogo.values()].filter((m) => m.disponivelCatalogo !== false && (m.preco ?? 0) > 0).map((m) => produtoDoModelo(api, m))}
            wishlist={api.character.wishlist ?? []}
            onAlternarWishlist={api.alternarWishlist}
            saldo={aretz ?? 0}
            onDefinirSaldo={aretz == null ? undefined : definirAretz}
            usados={api.carga.ocupados}
            capacidade={api.carga.capacidade}
            arsRegioesInstaladas={(api.character.escalpos_instalados ?? []).filter(i => i.contentId === "escalpos_armadura_reativa_subdermica_ars" && i.regiaoArs).map(i => i.regiaoArs!)}
            onComprar={(slug, n, precoUnitario, regiaoArs) => {
              const modelo = api.catalogo.get(slug);
              if (modelo) api.comprarItem(slug, n, "aretz_informal", precoUnitario, regiaoArs);
            }}
            onFechar={fechar}
          />}
        </JanelaMercado>
      )}
    </section>
  );
}

/**
 * O dano como o sistema o escreve: "1d6 cortante/perfurante".
 *
 * Três casos, nesta ordem. Subtipo FIXO (`subtipo_dano`, ex.: a
 * carabina é perfurante) manda. Senão, os subtipos que o portador
 * ESCOLHE na hora (`subtipos_dano_possiveis`, ex.: a adaga corta ou
 * perfura) entram unidos por "/" — com um ponto de quebra logo depois,
 * para a linha quebrar em "cortante/" + "perfurante". Só quando não há nenhum subtipo é
 * que o tipo aparece — "físico" e "energético" são a família, e dizer
 * "1d6 físico cortante" seria dizer duas vezes a mesma coisa, sendo a
 * primeira a menos informativa.
 */
export function descricaoDoDano(modelo: ItemContent | undefined, corpo?: number, modoId?: string | null): { dado: string; tipo: string | null } | null {
  if (!modelo?.danoBase) return null;
  // Na ficha (com o Corpo do personagem), o dano já mostra Corpo somado; no Mercado, o dado puro.
  const base = (modelo.modosAtaque?.find((m) => m.id === modoId) ?? modelo.modosAtaque?.[0])?.dado_dano ?? modelo.danoBase;
  const dado = corpo != null && somaCorpoNoDano(modelo, modoId) ? somarCorpoNoDano(base, corpo) : base;
  if (modelo.subtipoDano) return { dado, tipo: modelo.subtipoDano };
  if (modelo.subtiposDanoPossiveis.length > 0) {
    return { dado, tipo: modelo.subtiposDanoPossiveis.join("/\n") };
  }
  return { dado, tipo: modelo.tipoDano };
}

/** Arma que também se arremessa: o dano de cada jeito, já com o Corpo. Quem escolhe é o ataque. */
export function danosPorModo(modelo: ItemContent | undefined, corpo: number): { dado: string; nome: string }[] | null {
  const modos = modelo?.modosAtaque ?? [];
  return modos.length < 2 ? null : modos.map((m) => ({ dado: descricaoDoDano(modelo, corpo, m.id)?.dado ?? m.dado_dano, nome: m.id === "arremesso" ? "Arremesso" : "Corpo a corpo" }));
}

/** O alcance como se lê: "Adjacente", "Adjacente (até 2 m)", "10 m (máx 20 m)". */
export function descricaoDoAlcance(modelo: ItemContent | undefined): string | null {
  const a = modelo?.alcance;
  if (!a) return null;
  if (a.tipo === "adjacente") {
    return a.estendidoM != null ? `Adjacente (até ${a.estendidoM} m)` : "Adjacente";
  }
  if (a.tipo === "distancia" && a.eficazM != null) {
    return a.maxM != null ? `${a.eficazM} m (máx ${a.maxM} m)` : `${a.eficazM} m`;
  }
  return a.tipo;
}

/** Classificação publicada do item, compartilhada entre catálogo e equipamento. */
export function descricaoDoPorte(modelo: ItemContent | undefined): string | null {
  const porte = modelo?.classePorte?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (porte === "leve") return "Leve";
  if (porte === "media" || porte === "medio") return "Médio";
  if (porte === "pesada" || porte === "pesado") return "Pesado";
  return null;
}

/** Preserva a regra editorial de munição (incluindo consumo por disparo). */
export function descricaoDaMunicao(modelo: ItemContent | undefined): string | null {
  if (!modelo) return null;
  const editorial = (modelo.descricao_longa ?? "").split(/^\s*Dados da lista de mercadorias:/im)[0];
  const linha = editorial.split("\n").map(l => l.replace(/\*\*/g, "").trim()).find(l => /^(?:[-*•]\s+)?Munição:/i.test(l));
  return linha?.replace(/^(?:[-*•]\s+)?Munição:\s*/i, "").trim() || (modelo.municaoMax != null ? String(modelo.municaoMax) : null);
}
