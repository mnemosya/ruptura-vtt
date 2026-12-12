import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COMPENDIO_V15 } from "./configuracao";
import { blocosEmOrdem } from "./converter";
import type { ClienteNotion } from "./notion";
import { coletarCompendioV15 } from "./preparar";
import { blocosParaCodex } from "./compatibilidade";
import { chaveImagem, otimizarImagem, type RelatorioSincronizacao } from "./sincronizar";
import { extrairCatalogos } from "./catalogos";
import { prepararMagiasPublicadas, type MagiaPublicada } from "./magiasPublicadas";
import { hashCanonico } from "../contentSchema/canonicalHash";
import type { CapituloCompendio } from "./tipos";

export const PACK_NOVO_LIVRO = COMPENDIO_V15.destino.pack;

type Documento = { id: string; content_type: string; slug: string; nome: string; payload: unknown; payload_hash: string; esperado: string | null };
type Vigente = { id: string; slug: string; payload_hash: string; status: string };
type Rodada = { revisao: string | null; existentes: Vigente[]; magias: MagiaPublicada[] };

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
  await materializar(candidato.documentos);
  for (const capitulo of candidato.documentos) {
    const slug = capitulo.notionPageId;
    const id = "capitulo:" + slug;
    const payload = { ...capitulo, blocos: blocosParaCodex(capitulo.blocos) };
    documentos.push({ id, content_type: "capitulo", slug, nome: capitulo.titulo, payload,
      payload_hash: hashCanonico(payload), esperado: existentes.get(id)?.payload_hash ?? null });
  }
  documentos.push(...magias.documentos.map(d => ({ ...d, payload_hash: hashCanonico(d.payload) })));
  for (const magia of vigente.magias) existentes.set(magia.id, magia);
  const manifesto = {
    ...candidato.manifesto,
    ultimaVerificacao: new Date().toISOString(),
    inventarioMagias: candidato.inventario,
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

async function materializarImagens(supabase: SupabaseClient, documentos: CapituloCompendio[]) {
  const bucket = supabase.storage.from("compendio");
  const cache = new Map<string, { url: string; largura?: number; altura?: number }>();
  async function imagem(url: string) {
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
    const resp = await fetch(existenteNoBucket ? publica : url, { signal: AbortSignal.timeout(25_000), redirect: "error" });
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

  for (const doc of documentos) {
    for (const bloco of blocosEmOrdem(doc.blocos)) {
      if (bloco.tipo === "imagem") Object.assign(bloco, await imagem(bloco.url));
      if (bloco.tipo === "galeria") for (const card of bloco.itens) {
        if (card.imagem) card.imagem = (await imagem(card.imagem)).url;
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
  const { data: magias, error: erroMagias } = await supabase.from("content_documents").select("id,slug,payload_hash,status,payload")
    .eq("content_type", "spell");
  if (erroMagias) throw new Error(erroMagias.message);
  const revisao = pack?.content_hash ?? null;
  const { documentos, manifesto, rel } = await prepararRodadaNovoLivro(notion, { revisao, existentes: data ?? [], magias: (magias ?? []) as MagiaPublicada[] },
    docs => materializarImagens(supabase, docs));
  const { error: falha } = await supabase.rpc("ativar_livro_ruptura", {
    esperada: revisao, revisao: randomUUID(), manifesto, documentos,
  });
  if (falha) throw new Error(falha.message);
  return rel;
}
