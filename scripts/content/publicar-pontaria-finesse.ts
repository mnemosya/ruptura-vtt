/**
 * Balística e Precisão → Pontaria e Finesse: arquivos de `content/`, conteúdo
 * publicado, personagens e rascunhos da Forja. Sem `--publicar`, nada é gravado no banco.
 *
 *   npx tsx scripts/content/publicar-pontaria-finesse.ts --arquivos                    (só content/)
 *   npx tsx scripts/content/publicar-pontaria-finesse.ts --copia <pasta>               (prévia, guarda a cópia)
 *   npx tsx scripts/content/publicar-pontaria-finesse.ts --copia <pasta> --publicar
 *   npx tsx scripts/content/publicar-pontaria-finesse.ts --voltar <cópia.json>
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { trocaDaFicha, trocarNaProgressao, trocarNoBriefing, trocarPericias } from "../../src/lib/character/periciasRenomeadas";
import { trocarPericiasNoConteudo } from "./pontariaFinesse";

config({ path: ".env.local", quiet: true });

type Obj = Record<string, unknown>;
type Doc = Obj & { id: string; content_type: string; version: string | null; source_pack_id: string | null; source_pack_version: string | null; payload: Obj; payload_hash: string };
type Ficha = { id: string; payload: Obj };
type Rascunho = { campaign_id: string; payload: Obj };

const ARQUIVOS = [
  "db_acoes_combate_normalizado_v1_1", "db_equipamentos_normalizado_v1_2", "db_escalpos_normalizado_v1_3", "db_magias_normalizado_v1_3",
  "db_propriedades_normalizado_v1", "db_regras_personagem_normalizado_v1_4", "db_tabelas_mestre_normalizado_v1", "db_talentos_normalizado_v1_3",
  "schema_acoes_combate_v1_1", "schema_escalpos_v1_3", "schema_magias_v1_3", "schema_propriedades_v1", "schema_regras_personagem_v1_4", "schema_talentos_v1_3",
  "v12/db_acoes_v1_2", "v12/db_classe_cacador_v1_2", "v12/db_classe_combatente_v1_2", "v12/db_classe_infiltrador_v1_2", "v12/db_classe_tecnico_v1_2",
  "v12/db_classe_vanguarda_v1_2", "v12/db_magias_v1_2_metadados", "v12/db_magias_vertentes_v1_2", "v12/db_mercado_companheiros_v1_2", "v12/db_mercado_itens_v1_2",
  "v15/db_arsenal_v1_5", "v15/db_propriedades_arma_v1_5",
];

const canonico = (v: unknown): string => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(canonico).join(",")}]`
  : `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonico((v as Obj)[k])}`).join(",")}}`;
const hash = (v: unknown) => createHash("sha256").update(canonico(v)).digest("hex");
const igual = (a: unknown, b: unknown) => canonico(a) === canonico(b);
const depoisDe = (nome: string) => { const i = process.argv.indexOf(nome); return i > 0 ? process.argv[i + 1] : undefined; };
const conferir = <T,>(oQue: string, r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(`${oQue}: ${r.error.message}`); return r.data; };

/** Cada diferença, com o caminho. */
function diferencas(a: unknown, b: unknown, onde = ""): string[] {
  if (igual(a, b)) return [];
  if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b) && (!Array.isArray(a) || (a.length === (b as unknown[]).length && typeof a[0] === "object"))) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => diferencas((a as Obj)[k], (b as Obj)[k], `${onde}.${k}`));
  }
  return [`${onde}: ${curto(a, b)} → ${curto(b, a)}`];
}
function curto(x: unknown, outro: unknown): string {
  const t = typeof x === "string" ? x : JSON.stringify(x) ?? "—", o = typeof outro === "string" ? outro : JSON.stringify(outro) ?? "";
  if (t.length < 90) return t;
  let i = 0; while (i < t.length && t[i] === o[i]) i++;
  return `…${t.slice(Math.max(0, i - 30), i + 60).replace(/\n/g, " ")}…`;
}

function fichaNova(p: Obj): Obj {
  const pericias = p.pericias as Record<string, number> | undefined;
  if (!pericias) return p;
  const troca = trocaDaFicha(pericias);
  return { ...p, pericias: trocarPericias(pericias, troca), ...(p.progressao ? { progressao: trocarNaProgressao(p.progressao, troca) } : {}), ...(p.metadados ? { metadados: trocarNoBriefing(p.metadados as Obj) } : {}) };
}
function rascunhoNovo(p: Obj): Obj {
  const pericias = (p.pericias ?? {}) as Record<string, number>, avancos = (p.avancos ?? {}) as Record<string, { pericias?: Record<string, number> }>;
  const total = (id: string) => (pericias[id] ?? 0) + Object.values(avancos).reduce((s, a) => s + (a.pericias?.[id] ?? 0), 0);
  const troca = trocaDaFicha({ balistica: total("balistica"), precisao: total("precisao") });
  return {
    ...p, ...(p.pericias ? { pericias: trocarPericias(pericias, troca) } : {}),
    ...(p.avancos ? { avancos: Object.fromEntries(Object.entries(avancos).map(([r, a]) => [r, a.pericias ? { ...a, pericias: trocarPericias(a.pericias, troca) } : a])) } : {}),
  };
}

function arquivos() {
  for (const nome of ARQUIVOS) {
    const caminho = `content/${nome}.json`, antes = readFileSync(caminho, "utf8"), dado = JSON.parse(antes) as unknown;
    const fim = antes.endsWith("\n") ? "\n" : "";
    if (JSON.stringify(dado, null, 2) + fim !== antes) throw new Error(`${caminho}: formatação inesperada, não mexi.`);
    const novo = trocarPericiasNoConteudo(dado), d = diferencas(dado, novo);
    if (d.length) writeFileSync(caminho, JSON.stringify(novo, null, 2) + fim);
    console.log(`\n## ${nome}: ${d.length}`);
    for (const x of d) console.log(`   ${x}`);
  }
}

async function main() {
  if (process.argv.includes("--arquivos")) return arquivos();
  const url = process.env.SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
  const db = createClient(url, chave, { auth: { persistSession: false } });
  const gravarFicha = async (f: Ficha) => conferir(`personagem ${f.id}`, await db.from("characters").update({ payload: f.payload }).eq("id", f.id));
  const gravarRascunho = async (r: Rascunho & Obj) => conferir("rascunho", await db.from("character_creation_drafts").update({ payload: r.payload }).eq("campaign_id", r.campaign_id).eq("owner_id", r.owner_id as string));

  const voltar = depoisDe("--voltar");
  if (voltar) {
    const c = JSON.parse(readFileSync(voltar, "utf8")) as { documentos: Doc[]; fichas: Ficha[]; rascunhos: (Rascunho & Obj)[] };
    if (c.documentos.length) conferir("voltar o conteúdo", await db.from("content_documents").upsert(c.documentos, { onConflict: "id" }));
    for (const f of c.fichas) await gravarFicha(f);
    for (const r of c.rascunhos) await gravarRascunho(r);
    console.log(`Voltaram ${c.documentos.length} documentos, ${c.fichas.length} personagens e ${c.rascunhos.length} rascunhos.`);
    return;
  }

  const docs: Doc[] = [];
  for (let de = 0; ; de += 500) {
    const parte = conferir("ler o conteúdo", await db.from("content_documents").select("*").eq("status", "published").neq("content_type", "capitulo").order("id").range(de, de + 499)) as Doc[];
    docs.push(...parte);
    if (parte.length < 500) break;
  }
  const fichas = conferir("ler personagens", await db.from("characters").select("id, payload").limit(1000)) as Ficha[];
  const rascunhos = conferir("ler rascunhos", await db.from("character_creation_drafts").select("*").limit(1000)) as (Rascunho & Obj)[];

  const mudam = docs.map((d) => ({ d, payload: trocarPericiasNoConteudo(d.payload) })).filter((x) => !igual(x.d.payload, x.payload));
  const fMudam = fichas.map((f) => ({ f, payload: fichaNova(f.payload) })).filter((x) => !igual(x.f.payload, x.payload));
  const rMudam = rascunhos.map((r) => ({ r, payload: rascunhoNovo(r.payload) })).filter((x) => !igual(x.r.payload, x.payload));
  for (const { d, payload } of mudam) { console.log(`\n${d.id}`); for (const x of diferencas(d.payload, payload)) console.log(`   ${x}`); }
  console.log(`\n${mudam.length} documentos, ${fMudam.length} personagens e ${rMudam.length} rascunhos mudam.`);
  const v = (p: Obj, id: string) => (p.pericias as Record<string, number>)?.[id] ?? 0;
  for (const { f, payload } of fMudam) {
    if (v(f.payload, "balistica") || v(f.payload, "precisao")) console.log(`   ${f.id.slice(0, 8)}  Balística ${v(f.payload, "balistica")}, Precisão ${v(f.payload, "precisao")} → Pontaria ${v(payload, "pontaria")}, Finesse ${v(payload, "finesse")}`);
  }

  const pasta = depoisDe("--copia");
  if (pasta) {
    mkdirSync(pasta, { recursive: true });
    const arquivo = join(pasta, `pontaria-antes-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    writeFileSync(arquivo, JSON.stringify({ documentos: mudam.map((x) => x.d), fichas: fMudam.map((x) => x.f), rascunhos: rMudam.map((x) => x.r) }, null, 1));
    console.log(`Cópia: ${arquivo}`);
  }
  if (!process.argv.includes("--publicar")) return;
  if (!pasta) throw new Error("Publicar pede --copia <pasta>.");

  if (mudam.length) {
    conferir("publicar", await db.from("content_documents").upsert(mudam.map(({ d, payload }) => ({ ...d, payload, payload_hash: hash(payload) })), { onConflict: "id" }));
    conferir("histórico", await db.from("content_changelog").insert(mudam.map(({ d, payload }) => ({
      document_id: d.id, content_type: d.content_type, change_type: "updated", pack_id: d.source_pack_id, pack_version: d.source_pack_version,
      payload_before: d.payload, payload_after: payload, payload_hash_before: d.payload_hash, payload_hash_after: hash(payload),
      version_before: d.version, version_after: d.version, summary: "Pontaria e Finesse", changed_paths: Object.keys(payload).filter((k) => !igual(d.payload[k], payload[k])).sort(),
    }))));
  }
  for (const { f, payload } of fMudam) await gravarFicha({ id: f.id, payload });
  for (const { r, payload } of rMudam) await gravarRascunho({ ...r, payload });
  console.log("Publicado.");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
