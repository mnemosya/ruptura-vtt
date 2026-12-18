/** Verifica caminhos sem carregar a aplicação, executar os scripts ou abrir o banco. */
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import ts from "typescript";

const raiz = process.cwd();
const erros = [];
const pacote = JSON.parse(readFileSync("package.json", "utf8"));
for (const [nome, comando] of Object.entries(pacote.scripts)) {
  for (const [arquivo] of comando.matchAll(/\b(?:scripts|tests)\/[\w./-]+\.(?:m?[jt]s|cjs|sh|py)\b/g)) {
    if (!existsSync(arquivo)) erros.push(`${nome} aponta para ${arquivo}, que não existe`);
  }
}

const config = ts.getParsedCommandLineOfConfigFile("tsconfig.json", {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic(d) { throw new Error(String(d.messageText)); },
});
const caminho = (arquivo) => relative(raiz, arquivo).split(sep).join("/");
const cache = ts.createModuleResolutionCache(raiz, (arquivo) => arquivo, config.options);
let total = 0;
for (const arquivo of config.fileNames) {
  const origem = caminho(arquivo);
  if (!origem.startsWith("src/") || origem.startsWith("src/app/dev/")) continue;
  const codigo = readFileSync(arquivo, "utf8");
  for (const { fileName: nome } of ts.preProcessFile(codigo).importedFiles) {
    if (!nome.startsWith(".") && !nome.startsWith("@/") && !nome.startsWith("@content/")) continue;
    const modulo = ts.resolveModuleName(nome, arquivo, config.options, ts.sys, cache).resolvedModule;
    // Estilos e imagens passam pelo empacotador do Next.js.
    if (!modulo) continue;
    const destino = caminho(resolve(modulo.resolvedFileName));
    total++;
    if (/^(src\/app\/dev|scripts|tests)\//.test(destino)) {
      erros.push(`${origem} importa código de desenvolvimento de ${destino}`);
    }
    if (origem.startsWith("src/lib/") && /^src\/(app|features|components)\//.test(destino)) {
      erros.push(`${origem} depende da camada de interface em ${destino}`);
    }
  }
}

// Versões exibidas vêm do package.json e de VERSAO_ATUAL_COMPENDIO (compendio/tipos.ts), nunca de um número escrito no texto.
const versaoEscrita = /(RUPTURA|ENGINE)\s+v\d+\.\d/;
for (const arquivo of config.fileNames) {
  const origem = caminho(arquivo);
  if (!/^src\/(app|features|components)\//.test(origem) || origem.startsWith("src/app/dev/")) continue;
  readFileSync(arquivo, "utf8").split("\n").forEach((linha, i) => {
    if (versaoEscrita.test(linha) && !/^\s*(\*|\/\/|\/\*|\{\/\*)/.test(linha)) {
      erros.push(`${origem}:${i + 1} escreve a versão à mão; use NEXT_PUBLIC_APP_VERSION ou VERSAO_ATUAL_COMPENDIO`);
    }
  });
}

console.log(`${Object.keys(pacote.scripts).length} comandos npm e ${total} imports internos verificados.`);
if (erros.length) {
  console.error(erros.join("\n"));
  process.exitCode = 1;
}
