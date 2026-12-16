/** Saída JSON em stdout. Código 2 identifica inventário incompleto; 1, entrada inválida. */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { extrairCatalogos } from "./catalogos-v15";
import { compararCatalogos } from "./comparar-catalogos-v15";
import { fixtureCatalogos } from "../../tests/fixtures/catalogos-v15";

const ler = (arquivo: string | URL) => JSON.parse(readFileSync(arquivo, "utf8"));
try {
  const [entrada, pareceres, ...extras] = process.argv.slice(2);
  if (!entrada || extras.length) throw new Error("Informe a captura local ou --fixture e, opcionalmente, o arquivo de pareceres.");
  const fixture = entrada === "--fixture";
  const captura = fixture ? fixtureCatalogos() : ler(entrada);
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const candidato = extrairCatalogos(captura, commit);
  const base = ler(new URL("../../content/v12/db_magias_vertentes_v1_2.json", import.meta.url));
  const diff = compararCatalogos(candidato, base.magias, pareceres ? ler(pareceres) : []);
  process.stdout.write(JSON.stringify({ amostraSintetica: fixture, candidato, diff }, null, 2) + "\n");
  if (candidato.problemas.length) process.exitCode = 2;
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
}
