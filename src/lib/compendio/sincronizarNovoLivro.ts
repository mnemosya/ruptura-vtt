import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COMPENDIO_V15, versaoProcessamento } from "./configuracao";
import { blocosEmOrdem, type BlocoNotion } from "./converter";
import type { ClienteNotion } from "./notion";
import { coletarCompendioV15, conferirRevisaoCapturada } from "./preparar";
import { blocosParaCodex } from "./compatibilidade";
import { chaveImagem, otimizarImagem, type RelatorioSincronizacao } from "./sincronizar";
import { prepararCatalogosEditoriais, textosDaVertente, type CatalogoVigente } from "./catalogosEditoriais";
import { extrairCatalogos } from "./catalogos";
import { prepararMagiasPublicadas, type MagiaPublicada } from "./magiasPublicadas";
import { hashCanonico } from "../contentSchema/canonicalHash";
import type { CapituloCompendio } from "./tipos";

export const PACK_NOVO_LIVRO = COMPENDIO_V15.destino.pack;

type Documento = { id: string; content_type: string; slug: string; nome: string; payload: unknown; payload_hash: string; esperado: string | null };
type Vigente = { id: string; slug: string; payload_hash: string; status: string };
type Rodada = { revisao: string | null; existentes: Vigente[]; magias: MagiaPublicada[]; catalogos?: CatalogoVigente[] };

export async function prepararRodadaNovoLivro(
  notion: ClienteNotion,
  vigente: Rodada,
  materializar: (documentos: CapituloCompendio[]) => Promise<void>,
) {
  const primeira = vigente.revisao === null;
  const captura = await coletarCompendioV15(notion, primeira);
  const candidato = extrairCatalogos(captura, null, primeira);
  if (!candidato.inventarioConforme) throw new Error(candidato.problemas.join("\n"));

  const existentes = new Map(vigente.existentes.map(d => [d.id, d]));
  const relatados = new Set<string>();
  const removidos = vigente.existentes.filter(d => d.status === "published" && d.id.startsWith("capitulo:"))
    .filter(d => !candidato.documentos.some(p => "capitulo:" + p.notionPageId === d.id));
  const documentos: Documento[] = [];
  for (const capitulo of candidato.documentos) {
    const id = "capitulo:" + capitulo.notionPageId;
    if (relatados.has(id)) throw new Error("Capítulo repetido: " + id);
    relatados.add(id);
  }

  const magias = prepararMagiasPublicadas(candidato.magias, vigente.magias);
  const editoriais = prepararCatalogosEditoriais(candidato.documentos, vigente.catalogos ?? []);
  await materializar(candidato.documentos);
  for (const capitulo of candidato.documentos) {
    const slug = capitulo.notionPageId;
    const id = "capitulo:" + slug;
    const textosVertente = capitulo.categoriaReferencia === "vertente" ? textosDaVertente(capitulo.blocos) : undefined;
    const payload = { ...capitulo, textosVertente, blocos: blocosParaCodex(capitulo.blocos) };
    documentos.push({ id, content_type: "capitulo", slug, nome: capitulo.titulo, payload,
      payload_hash: hashCanonico(payload), esperado: existentes.get(id)?.payload_hash ?? null });
  }
  documentos.push(...magias.documentos.map(d => ({ ...d, payload_hash: hashCanonico(d.payload) })));
  // Ausência confirmada em uma nova captura já vinculada ao Novo Livro.
  // Preserva a leitura e a conjuração dos slugs aprendidos anteriormente.
  if (!primeira) {
    for (const doc of vigente.magias) {
      if (doc.source_pack_id !== PACK_NOVO_LIVRO || !magias.ausentes.includes(doc.id)) continue;
      const payload = { ...doc.payload, disponivel_catalogo: false };
      documentos.push({ id: doc.id, content_type: "spell", slug: doc.slug, nome: doc.payload.nome ?? doc.slug,
        payload, payload_hash: hashCanonico(payload), esperado: doc.payload_hash });
    }
  }
  for (const doc of editoriais.documentos) {
    if (doc.payload_hash) existentes.set(doc.id, doc);
    documentos.push({
      id: doc.id, slug: doc.slug, content_type: doc.content_type, nome: String(doc.payload.nome ?? doc.slug),
      payload: doc.payload, payload_hash: hashCanonico(doc.payload), esperado: doc.payload_hash || null,
    });
  }
  for (const magia of vigente.magias) existentes.set(magia.id, magia);
  await conferirRevisaoCapturada(notion, captura);
  const manifesto = {
    ...candidato.manifesto,
    ultimaVerificacao: new Date().toISOString(),
    inventarioMagias: candidato.inventario,
    catalogosSemCorrespondencia: editoriais.pendentes,
    modulosComContratoLegado: editoriais.modulosComContratoLegado,
    ausentes: [...removidos.map(d => d.id), ...magias.ausentes],
  };
  const rel: RelatorioSincronizacao = {
    criados: [], atualizados: [], inalterados: [], arquivados: [], falhas: [], naoSuportados: {},
    imagensCopiadas: 0, bytesOriginais: 0, bytesGravados: 0, imagensOrfasRemovidas: 0, requisicoesNotion: notion.requisicoes(),
  };
  for (const d of documentos) {
    const existente = existentes.get(d.id);
    (existente?.status !== "published" ? rel.criados : d.esperado === d.payload_hash ? rel.inalterados : rel.atualizados).push(d.nome);
  }
  return { documentos, manifesto, rel };
}

interface PaginaLida {
  editado_em: string;
  processamento: string;
  blocos: BlocoNotion[];
}

export interface CheckpointLivro {
  ler(id: string): Promise<PaginaLida | null>;
  guardar(id: string, pagina: PaginaLida): Promise<void>;
}

export function retomarLeitura(
  leitor: ClienteNotion,
  checkpoint: CheckpointLivro,
  agora = Date.now,
  janelaMs = 45_000,
): ClienteNotion {
  const comecou = agora();
  let baixadas = 0;
  const processamento = versaoProcessamento(leitor.configuracao);
  const paginas = new Map<string, Awaited<ReturnType<ClienteNotion["pagina"]>>>();
  const checagens = new Set<string>([COMPENDIO_V15.raiz, ...COMPENDIO_V15.galerias.map(g => g.capitulo)]);
  return {
    ...leitor,
    async pagina(id) {
      const vigente = await leitor.pagina(id);
      paginas.set(id, vigente);
      return vigente;
    },
    async blocos(id) {
      if (checagens.has(id)) return leitor.blocos(id);
      const meta = paginas.get(id) ?? await leitor.pagina(id);
      const cache = await checkpoint.ler(id);
      if (cache?.processamento === processamento && cache.editado_em === meta.editadoEm) return cache.blocos;
      if (baixadas > 0 && agora() - comecou >= janelaMs) {
        throw new Error("Leitura parcial guardada. A próxima sincronização retoma o Novo Livro.");
      }
      const blocos = await leitor.blocos(id);
      const revista = await leitor.pagina(id);
      if (revista.editadoEm !== meta.editadoEm) throw new Error(`A página ${id} mudou durante a coleta.`);
      await checkpoint.guardar(id, { editado_em: meta.editadoEm, processamento, blocos });
      baixadas++;
      return blocos;
    },
  };
}

async function materializarImagens(supabase: SupabaseClient, documentos: CapituloCompendio[], notion: ClienteNotion) {
  const bucket = supabase.storage.from("compendio");
  const cache = new Map<string, { url: string; largura?: number; altura?: number }>();
  async function imagem(url: string, origemBloco?: string) {
    const origem = new URL(url);
    if (origem.protocol !== "https:" || origem.username || origem.password) {
      throw new Error("Origem de imagem inválida.");
    }
    const gerenciado = origem.hostname === "file.notion.so" ||
      /^prod-files-secure\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(origem.hostname) ||
      (/^s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(origem.hostname) &&
        origem.pathname.startsWith("/secure.notion-static.com/"));
    if (!gerenciado) return { url, largura: undefined, altura: undefined };
    const chave = chaveImagem(url);
    const achada = cache.get(chave);
    if (achada) return achada;
    const { data: existente, error: consultaErro } = await bucket.list("", { search: chave, limit: 2 });
    if (consultaErro) throw new Error(consultaErro.message);
    const publica = bucket.getPublicUrl(chave).data.publicUrl;
    const existenteNoBucket = existente?.some(f => f.name === chave);
    const baixar = (endereco: string) => fetch(endereco, { signal: AbortSignal.timeout(25_000), redirect: "error" });
    let resp = await baixar(existenteNoBucket ? publica : url);
    if (!resp.ok && !existenteNoBucket && origemBloco && (resp.status === 403 || resp.status === 401)) {
      const renovada = await notion.imagem?.(origemBloco);
      if (renovada && chaveImagem(renovada) === chave && new URL(renovada).origin === origem.origin) {
        resp = await baixar(renovada);
      }
    }
    if (!resp.ok) throw new Error("Imagem indisponível na sincronização.");
    const contentType = resp.headers.get("content-type")?.split(";")[0];
    if (!contentType?.startsWith("image/") || contentType === "image/svg+xml") {
      throw new Error("Formato de imagem indisponível na sincronização.");
    }
    const bytes = await resp.arrayBuffer();
    const otimizar = !existenteNoBucket && chave.endsWith(".webp");
    const dados = otimizar ? await otimizarImagem(bytes) : Buffer.from(bytes);
    const { width, height } = await sharp(dados).metadata();
    if (!existenteNoBucket) {
      const { error } = await bucket.upload(chave, dados, { contentType: otimizar ? "image/webp" : contentType, upsert: false });
      if (error && error.name !== "StorageApiError") throw new Error(error.message);
      if (error && !(await bucket.exists(chave)).data) throw new Error(error.message);
    }
    const result = { url: publica, largura: width, altura: height };
    cache.set(chave, result);
    return result;
  }

  const origensDasImagens = new Map(documentos.flatMap(doc => [...blocosEmOrdem(doc.blocos)].flatMap(b =>
    b.tipo === "imagem" && b.origem ? [[b.url, b.origem] as const] : []
  )));
  for (const doc of documentos) {
    for (const bloco of blocosEmOrdem(doc.blocos)) {
      if (bloco.tipo === "imagem") Object.assign(bloco, await imagem(bloco.url, bloco.origem));
      if (bloco.tipo === "galeria") for (const card of bloco.itens) {
        if (card.imagem) card.imagem = (await imagem(card.imagem, origensDasImagens.get(card.imagem))).url;
        if (card.icone?.startsWith("https://")) card.icone = (await imagem(card.icone)).url;
      }
    }
    const primeiro = doc.blocos.findIndex(b => b.tipo !== "divisor");
    const b = doc.blocos[primeiro];
    if (b?.tipo === "imagem" && !b.legenda.length && b.largura && b.altura) {
      doc.capa = { url: b.url, largura: b.largura, altura: b.altura };
      doc.blocos.splice(primeiro, 1);
    }
  }
}

export async function sincronizarNovoLivro(notion: ClienteNotion, supabase: SupabaseClient) {
  const { data: pack, error: erroPack } = await supabase.from("content_packs").select("content_hash,manifest").eq("id", PACK_NOVO_LIVRO).maybeSingle();
  if (erroPack) throw new Error(erroPack.message);
  if (pack?.manifest?.sincronizacaoPausada) throw new Error("A sincronização está pausada após a reversão.");
  const { data, error } = await supabase.from("content_documents").select("id,slug,payload_hash,status")
    .eq("source_pack_id", PACK_NOVO_LIVRO).eq("content_type", "capitulo");
  if (error) throw new Error(error.message);
  async function lerCatalogos<T>(tipos: string[]): Promise<T[]> {
    const resultado: T[] = [];
    const tamanho = 500;
    for (let inicio = 0; ; inicio += tamanho) {
      const { data: lote, error } = await supabase.from("content_documents")
        .select("id,slug,payload_hash,status,payload,content_type,source_pack_id")
        .in("content_type", tipos).in("status", ["published", "archived"]).order("id").range(inicio, inicio + tamanho - 1);
      if (error) throw new Error(error.message);
      resultado.push(...(lote as T[] ?? []));
      if ((lote?.length ?? 0) < tamanho) return resultado;
    }
  }
  const [magias, catalogos] = await Promise.all([
    lerCatalogos<MagiaPublicada>(["spell"]),
    lerCatalogos<CatalogoVigente>(["class", "subclass", "condition", "combat_action", "item", "rune", "escalpo", "companion_model"]),
  ]);
  const revisao = pack?.content_hash ?? null;
  const leitor = retomarLeitura(notion, {
    async ler(id) {
      const { data, error } = await supabase.from("ruptura_livro_paginas_lidas")
        .select("editado_em,processamento,blocos").eq("pagina", id).maybeSingle();
      if (error) throw new Error(error.message);
      return data as PaginaLida | null;
    },
    async guardar(id, pagina) {
      const { error } = await supabase.from("ruptura_livro_paginas_lidas").upsert({
        pagina: id, ...pagina, registrado_em: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
    },
  });
  const { documentos, manifesto, rel } = await prepararRodadaNovoLivro(leitor, { revisao, existentes: data ?? [], magias, catalogos },
    docs => materializarImagens(supabase, docs, notion));
  const { error: falha } = await supabase.rpc("ativar_livro_ruptura", {
    esperada: revisao, revisao: randomUUID(), manifesto, documentos,
  });
  if (falha) throw new Error(falha.message);
  return rel;
}
