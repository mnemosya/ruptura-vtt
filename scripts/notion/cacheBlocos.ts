/**
 * Cache local dos blocos do Notion, para a sincronização rápida (--rapido).
 *
 * Guarda somente uma rodada bem-sucedida, por versão de fonte e conversor.
 * --rapido relê o nível externo e reaproveita filhos conhecidos de blocos que
 * mantiveram sua data de edição. --reler força a leitura pelo título.
 */

import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { semHifens, type BlocoNotion } from "../../src/lib/compendio/converter";
import { COMPENDIO_V12, versaoProcessamento } from "../../src/lib/compendio/configuracao";
import type { ClienteNotion, OpcoesClienteNotion } from "../../src/lib/compendio/notion";

const PASTA = join(process.cwd(), ".cache", "notion-blocos");

const chave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Texto do bloco (título do recolhível, do cabeçalho etc.), sem formatação. */
function textoDoBloco(b: BlocoNotion): string {
  const dados = b[b.type] as { rich_text?: { plain_text: string }[] } | undefined;
  return (dados?.rich_text ?? []).map((t) => t.plain_text).join("");
}

export function criarCacheBlocos(reler: string[], pasta = PASTA) {
  const arquivo = join(pasta, `${versaoProcessamento(COMPENDIO_V12)}.json`);
  const paginas = new Map<string, BlocoNotion[]>();
  try {
    const lidas = JSON.parse(readFileSync(arquivo, "utf8")) as Record<string, BlocoNotion[]>;
    for (const [id, blocos] of Object.entries(lidas)) {
      if (Array.isArray(blocos)) paginas.set(id, blocos);
    }
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code !== "ENOENT" && !(erro instanceof SyntaxError)) throw erro;
  }

  const guardados = new Map<string, BlocoNotion>();
  function indexar(blocos: BlocoNotion[]) {
    for (const bloco of blocos) {
      if (!bloco.filhos) continue;
      guardados.set(bloco.id, bloco);
      indexar(bloco.filhos);
    }
  }
  for (const blocos of paginas.values()) indexar(blocos);
  const alvos = new Set(reler.map(chave).filter(Boolean));
  // "VIGOR" também casa com "VIGOR (C)": basta o título começar pelo nome indicado.
  const indicado = (b: BlocoNotion) => { const t = chave(textoDoBloco(b)); return [...alvos].some((a) => t === a || t.startsWith(`${a} `)); };
  const releEste = (b: BlocoNotion): boolean => indicado(b) || (guardados.get(b.id)?.filhos ?? []).some(releEste);
  let reaproveitados = 0;

  const opcoes: OpcoesClienteNotion = {
    reaproveitar(b) {
      const anterior = guardados.get(b.id);
      if (!anterior?.filhos || typeof b.last_edited_time !== "string" || anterior.last_edited_time !== b.last_edited_time || releEste(b)) return undefined;
      reaproveitados++;
      return structuredClone(anterior.filhos);
    },
  };

  /** Guarda a árvore de cada página lida, para a próxima sincronização rápida. */
  function guardar(cliente: ClienteNotion): ClienteNotion {
    return {
      ...cliente,
      async blocos(id) {
        const blocos = await cliente.blocos(id);
        paginas.set(semHifens(id), blocos);
        return blocos;
      },
    };
  }

  function confirmar() {
    mkdirSync(pasta, { recursive: true, mode: 0o700 });
    const temporaria = mkdtempSync(join(pasta, "rodada-"));
    try {
      const tmp = join(temporaria, "blocos.json");
      writeFileSync(tmp, JSON.stringify(Object.fromEntries(paginas)), { mode: 0o600 });
      renameSync(tmp, arquivo);
    } finally {
      rmSync(temporaria, { recursive: true, force: true });
    }
  }

  // A rodada em memória pode aproveitar a versão anterior. Após iniciar uma
  // escrita real, deixa de existir cache reutilizável até a rodada confirmar.
  function invalidar() {
    rmSync(arquivo, { force: true });
  }

  return { opcoes, guardar, confirmar, invalidar, reaproveitados: () => reaproveitados, vazio: guardados.size === 0 };
}
