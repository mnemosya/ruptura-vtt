/**
 * Publica o Arsenal do livro 1.5 (armas, munições e propriedades, em `content/v15`)
 * e arquiva o que saiu. Sem `--publicar`, só mostra o que mudaria.
 *
 *   npx tsx scripts/content/publicar-arsenal.ts --copia <pasta>             (prévia, guarda a cópia)
 *   npx tsx scripts/content/publicar-arsenal.ts --copia <pasta> --publicar
 *   npx tsx scripts/content/publicar-arsenal.ts --voltar <cópia.json>       (desfaz a partir da cópia)
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

type Payload = Record<string, unknown> & { slug: string; nome: string };
type Doc = Record<string, unknown> & { id: string; slug: string; status: string; payload: Payload; payload_hash: string };
const FONTES = [{ tipo: "item", arquivo: "content/v15/db_arsenal_v1_5.json" }, { tipo: "property", arquivo: "content/v15/db_propriedades_arma_v1_5.json" }] as const;
const PACOTE = "notion-ruptura-v1-5", VERSAO = "1.5";

const canonico = (v: unknown): string => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(canonico).join(",")}]`
  : `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonico((v as Record<string, unknown>)[k])}`).join(",")}}`;
const hash = (v: unknown) => createHash("sha256").update(canonico(v)).digest("hex");
const depoisDe = (nome: string) => { const i = process.argv.indexOf(nome); return i > 0 ? process.argv[i + 1] : undefined; };
const mudou = (a: Payload | null, b: Payload) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].filter((k) => canonico(a?.[k] ?? null) !== canonico(b[k] ?? null)).sort();

async function main() {
  const url = process.env.SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
  const db = createClient(url, chave, { auth: { persistSession: false } });
  const conferir = <T,>(oQue: string, r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(`${oQue}: ${r.error.message}`); return r.data; };

  const voltar = depoisDe("--voltar");
  if (voltar) {
    const copia = JSON.parse(readFileSync(voltar, "utf8")) as { documentos: Doc[]; criados: string[] };
    conferir("voltar", await db.from("content_documents").upsert(copia.documentos, { onConflict: "id" }));
    if (copia.criados.length) conferir("arquivar os criados", await db.from("content_documents").update({ status: "archived" }).in("id", copia.criados));
    console.log(`Voltaram ${copia.documentos.length}; arquivados ${copia.criados.length} que não existiam.`);
    return;
  }

  const lidas = FONTES.map((f) => ({ tipo: f.tipo, ...(JSON.parse(readFileSync(f.arquivo, "utf8")) as { itens: Payload[]; arquivar: string[] }) }));
  const itens = lidas.flatMap((f) => f.itens.map((payload) => ({ tipo: f.tipo as string, id: `${f.tipo}:${payload.slug}`, payload }))), saem = lidas.flatMap((f) => f.arquivar.map((s) => `${f.tipo}:${s}`));
  const ids = [...itens.map((x) => x.id), ...saem];
  const antes = conferir("ler", await db.from("content_documents").select("*").in("id", ids)) as Doc[], de = new Map(antes.map((d) => [d.id, d]));
  const faltam = saem.filter((id) => !de.has(id));
  if (faltam.length) throw new Error(`Não achei para arquivar: ${faltam.join(", ")}`);

  const linhas = itens.flatMap(({ tipo, id, payload }) => {
    const velho = de.get(id), payload_hash = hash(payload);
    return velho?.payload_hash === payload_hash && velho.status === "published" ? [] : [{ tipo, id, velho, payload, payload_hash }];
  });
  const aArquivar = saem.map((id) => de.get(id)!).filter((d) => d.status !== "archived");
  for (const l of linhas) console.log(l.velho ? `muda  ${l.velho.payload.nome} → ${l.payload.nome}: ${mudou(l.velho.payload, l.payload).join(", ")}` : `nova  ${l.payload.nome}`);
  for (const d of aArquivar) console.log(`sai   ${d.payload.nome}`);
  console.log(`${linhas.filter((l) => !l.velho).length} novas, ${linhas.filter((l) => l.velho).length} mudam, ${aArquivar.length} saem.`);

  const pasta = depoisDe("--copia");
  if (pasta && (linhas.length || aArquivar.length)) {
    mkdirSync(pasta, { recursive: true });
    const arquivo = join(pasta, `arsenal-antes-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    writeFileSync(arquivo, JSON.stringify({ documentos: antes, criados: linhas.filter((l) => !l.velho).map((l) => l.id) }, null, 1));
    console.log(`Cópia: ${arquivo}`);
  }
  if (!process.argv.includes("--publicar")) return;
  if (!pasta) throw new Error("Publicar pede --copia <pasta>.");

  const agora = new Date().toISOString();
  if (linhas.length) conferir("publicar", await db.from("content_documents").upsert(linhas.map(({ tipo, id, payload, payload_hash }) => ({
    id, content_type: tipo, slug: payload.slug, nome: payload.nome, categoria: payload.categoria, subtipo: payload.subtipo, status: "published", version: VERSAO,
    source_pack_id: PACOTE, source_pack_version: VERSAO, payload, payload_hash, published_at: agora,
  })), { onConflict: "id" }));
  const arquivados = aArquivar.map((d) => { const payload = { ...d.payload, status: "archived", disponivel_catalogo: false } as Payload; return { ...d, status: "archived", payload, payload_hash: hash(payload), archived_at: agora, archive_reason: "Fora do Arsenal 1.5" }; });
  if (arquivados.length) conferir("arquivar", await db.from("content_documents").upsert(arquivados, { onConflict: "id" }));
  const historico = [...linhas.map((l) => ({ id: l.id, velho: l.velho, payload: l.payload, h: l.payload_hash })), ...arquivados.map((d) => ({ id: d.id, velho: de.get(d.id), payload: d.payload, h: d.payload_hash }))];
  if (historico.length) conferir("histórico", await db.from("content_changelog").insert(historico.map(({ id, velho, payload, h }) => ({
    document_id: id, content_type: id.split(":")[0], change_type: payload.status === "archived" ? "archived" : velho ? "updated" : "created", pack_id: PACOTE, pack_version: VERSAO,
    payload_before: velho?.payload ?? null, payload_after: payload, payload_hash_before: velho?.payload_hash ?? null, payload_hash_after: h,
    version_before: velho?.version ?? null, version_after: VERSAO, summary: payload.status === "archived" ? "Arsenal 1.5: retirada" : "Arsenal 1.5", changed_paths: mudou(velho?.payload ?? null, payload),
  }))));
  console.log("Publicado.");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
