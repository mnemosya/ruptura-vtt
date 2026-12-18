/**
 * Versão do VTT: calcula, registra e marca.
 *
 *   npm run versao              mostra a próxima versão e o que entra nela
 *   npm run versao -- --lancar  grava CHANGELOG.md e package.json, commita e cria a tag
 *   npm run versao -- --changelog  só reescreve o CHANGELOG.md a partir das tags
 *
 * As versões são as tags `vtt-v0.X.Y`. Desde a última tag:
 *   algum `feat`              → sobe o número do meio (0.4.0 → 0.5.0)
 *   só `fix`, `style`, `perf` → sobe o último (0.4.0 → 0.4.1)
 *   só `docs`, `test`, `chore`, `refactor`, `revert` → não há versão
 * O primeiro número só vira 1 por decisão (`--maior`), nunca sozinho.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const PREFIXO = "vtt-v";
const args = new Set(process.argv.slice(2));
// Data local (toISOString daria o dia seguinte depois das 21h no Brasil).
const hoje = () => new Date().toLocaleDateString("sv-SE");
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();

const SECOES = [
  { titulo: "Novidades", tipos: ["feat"] },
  { titulo: "Correções", tipos: ["fix"] },
  { titulo: "Ajustes visuais e desempenho", tipos: ["style", "perf"] },
];
const QUE_CONTAM = new Set(SECOES.flatMap((s) => s.tipos));
const ROTULO = /^(\w+)(?:\(([^)]+)\))?!?:\s*(.+)$/;

function tags() {
  return git("tag", "--list", `${PREFIXO}*`, "--sort=v:refname")
    .split("\n")
    .filter(Boolean)
    .map((tag) => ({ tag, versao: tag.slice(PREFIXO.length), data: git("log", "-1", "--format=%cs", tag) }));
}

function commits(intervalo) {
  const saida = git("log", "--no-merges", "--format=%h%x09%s", intervalo);
  return saida
    .split("\n")
    .filter(Boolean)
    .map((linha) => {
      const [hash, assunto] = linha.split("\t");
      const m = ROTULO.exec(assunto);
      return m ? { hash, tipo: m[1], escopo: m[2] ?? "", texto: m[3] } : null;
    })
    .filter((c) => c && QUE_CONTAM.has(c.tipo));
}

function proxima(atual, lista) {
  const [maior, menor, correcao] = atual.split(".").map(Number);
  if (args.has("--maior")) return `${maior + 1}.0.0`;
  if (lista.some((c) => c.tipo === "feat")) return `${maior}.${menor + 1}.0`;
  if (lista.length) return `${maior}.${menor}.${correcao + 1}`;
  return null;
}

function bloco({ versao, data, lista, inicio }) {
  const linhas = [`## ${versao} — ${data}`, ""];
  if (inicio) linhas.push("Início do projeto: primeiro commit do repositório.", "");
  else if (!lista.length) linhas.push("Sem mudanças de interface ou regra.", "");
  for (const secao of SECOES) {
    const itens = lista.filter((c) => secao.tipos.includes(c.tipo));
    if (!itens.length) continue;
    const linhasSecao = itens.map((c) => `- ${c.escopo ? `**${c.escopo}:** ` : ""}${c.texto} (${c.hash})`);
    // Versões grandes (o histórico retroativo) ficam recolhidas.
    if (itens.length > 25) {
      linhas.push(`<details><summary><strong>${secao.titulo}</strong> (${itens.length})</summary>`, "", ...linhasSecao, "", "</details>", "");
    } else {
      linhas.push(`### ${secao.titulo}`, "", ...linhasSecao, "");
    }
  }
  return linhas.join("\n");
}

function changelog(versoes) {
  const corpo = versoes
    .map((v, i) => bloco({ ...v, inicio: i === 0, lista: i ? commits(`${versoes[i - 1].tag}..${v.tag}`) : [] }))
    .reverse()
    .join("\n");
  return `# Histórico de versões do Ruptura VTT

Gerado por \`npm run versao\` a partir das mensagens de commit. Não edite à mão: o arquivo é reescrito a cada versão.

${corpo}`;
}

const existentes = tags();
if (!existentes.length) {
  console.error(`Nenhuma tag ${PREFIXO}* encontrada.`);
  process.exit(1);
}

if (args.has("--changelog")) {
  writeFileSync("CHANGELOG.md", changelog(existentes));
  console.log(`CHANGELOG.md reescrito com ${existentes.length} versões.`);
  process.exit(0);
}

const ultima = existentes.at(-1);
const pendentes = commits(`${ultima.tag}..HEAD`);
const nova = proxima(ultima.versao, pendentes);
if (!nova) {
  console.log(`Nada a lançar desde ${ultima.tag}: só docs, testes, refatoração ou manutenção.`);
  process.exit(0);
}

console.log(`${ultima.versao} → ${nova}\n`);
console.log(bloco({ versao: nova, data: hoje(), lista: pendentes }));

if (!args.has("--lancar")) {
  console.log("Prévia. Para gravar: npm run versao -- --lancar");
  process.exit(0);
}

const branch = git("rev-parse", "--abbrev-ref", "HEAD");
if (branch !== "main") {
  console.error(`Versões saem da main (você está em ${branch}).`);
  process.exit(1);
}

const tag = `${PREFIXO}${nova}`;
for (const arquivo of ["package.json", "package-lock.json"]) {
  const json = JSON.parse(readFileSync(arquivo, "utf8"));
  json.version = nova;
  if (json.packages?.[""]) json.packages[""].version = nova;
  writeFileSync(arquivo, `${JSON.stringify(json, null, 2)}\n`);
}
// O commit da versão é `chore`, então não entra na lista; a data é a de hoje.
writeFileSync("CHANGELOG.md", changelog([...existentes, { tag: "HEAD", versao: nova, data: hoje() }]));
const arquivos = ["CHANGELOG.md", "package.json", "package-lock.json"];
git("add", "--", ...arquivos);
git("commit", "-m", `chore(versao): ${tag}`, "--", ...arquivos);
git("tag", "-a", tag, "-m", `Ruptura VTT ${nova}`);
console.log(`\n${tag} criada. Envie com: git push origin main ${tag}`);
