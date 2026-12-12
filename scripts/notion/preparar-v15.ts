/**
 * npm run compendio:preparar-v15 -- --captura=/caminho/captura.json [--anterior=/caminho/candidato.json]
 * Entrada local no formato CapturaCompendioV15. Saída em .cache/compendio-v15.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { link, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { COMPENDIO_V15 } from "../../src/lib/compendio/configuracao";
import { prepararCompendioV15, type CapturaCompendioV15, type CandidatoCompendioV15 } from "../../src/lib/compendio/preparar";

async function main() {
  const args = process.argv.slice(2);
  const capturas = args.filter((arg) => arg.startsWith("--captura="));
  const anteriores = args.filter((arg) => arg.startsWith("--anterior="));
  if (capturas.length !== 1 || anteriores.length > 1 || args.length !== capturas.length + anteriores.length) {
    throw new Error("Use --captura=<arquivo JSON> e, opcionalmente, --anterior=<candidato JSON>.");
  }

  const captura = JSON.parse(await readFile(capturas[0].slice("--captura=".length), "utf8")) as CapturaCompendioV15;
  const anterior = anteriores.length
    ? JSON.parse(await readFile(anteriores[0].slice("--anterior=".length), "utf8")) as CandidatoCompendioV15
    : undefined;
  if (anteriores.length && (anterior?.manifesto?.versao !== "1.5" || anterior.manifesto.raiz !== captura.raiz
    || !Array.isArray(anterior.manifesto.paginas))) {
    throw new Error("O arquivo anterior precisa ser um candidato da mesma fonte v1.5.");
  }

  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" }).trim();
  const candidato = prepararCompendioV15(captura, commit, anterior?.manifesto.paginas);
  const corpo = JSON.stringify(candidato, null, 2) + "\n";
  const pasta = join(process.cwd(), COMPENDIO_V15.destino.pasta);
  const destino = join(pasta, createHash("sha256").update(corpo).digest("hex") + ".json");

  await mkdir(pasta, { recursive: true, mode: 0o700 });
  const temporaria = await mkdtemp(join(pasta, "candidato-"));
  try {
    const arquivo = join(temporaria, "candidato.json");
    await writeFile(arquivo, corpo, { mode: 0o600, flag: "wx" });
    try {
      // Cria o destino em uma operação e preserva qualquer artefato já existente.
      await link(arquivo, destino);
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "EEXIST" || await readFile(destino, "utf8") !== corpo) throw erro;
    }
  } finally {
    await rm(temporaria, { recursive: true, force: true });
  }
  console.log(`Candidato v1.5 validado com ${candidato.documentos.length} páginas. ${destino}`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : String(erro));
  process.exitCode = 1;
});
